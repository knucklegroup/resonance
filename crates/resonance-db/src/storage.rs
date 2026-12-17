//! Per-user stored-content sizes for the admin panel.
//!
//! All user content lives in the database: avatars and backdrops are data
//! URLs, video uploads stay local to the device (appearance contract), so
//! "disk usage of the userbase" is the sum of each account's stored bytes.
//!
//! Sizes are estimates, labelled as such in the UI: `LENGTH()` counts
//! characters on both backends (equal to bytes for the ASCII payloads that
//! dominate — data URLs, JSON, hashes), and id/integer/row overhead plus
//! indexes are excluded uniformly. Auth-secret tables (`sessions`,
//! `auth_tokens`, `app_passwords`) are excluded: they hold only hashes and
//! are negligible. `follows`/`blocks` are bare id pairs and excluded too.

use std::collections::HashMap;

use crate::{db::Db, DbError};

/// Estimated stored bytes plus scrobble count for one account.
pub struct UserStorageUsage {
    pub user_id: String,
    pub username: String,
    pub display_name: String,
    pub bytes: i64,
    pub listens: i64,
}

struct Entry {
    username: String,
    display_name: String,
    bytes: i64,
    listens: i64,
}

/// `SELECT key, bytes_expr ... GROUP BY key` aggregation helper. Every
/// statement must return `(TEXT, INTEGER)` with the byte sum already
/// `COALESCE`d to zero.
async fn byte_sums(db: &Db, sql: &str) -> Result<HashMap<String, i64>, DbError> {
    let rows: Vec<(String, i64)> = sqlx::query_as(sqlx::AssertSqlSafe(sql))
        .fetch_all(db.pool())
        .await?;
    Ok(rows.into_iter().collect())
}

/// Per-user disk usage, largest first. One grouped aggregate per content
/// table keeps the SQL portable (`$N`-free, `LENGTH` works on both
/// backends) instead of one dialect-specific mega-query.
pub async fn user_storage_usage(db: &Db) -> Result<Vec<UserStorageUsage>, DbError> {
    // Audited: every statement below is a hardcoded literal; only aggregate
    // math over fixed column names, no user input.
    let mut entries: HashMap<String, Entry> = HashMap::new();

    let profile_rows: Vec<(String, String, String, i64)> = sqlx::query_as(
        "SELECT id, username, display_name,
            COALESCE(LENGTH(username), 0) + COALESCE(LENGTH(display_name), 0)
            + COALESCE(LENGTH(avatar), 0) + COALESCE(LENGTH(email), 0)
            + COALESCE(LENGTH(country), 0) + COALESCE(LENGTH(timezone), 0)
            + COALESCE(LENGTH(appearance_font), 0)
            + COALESCE(LENGTH(appearance_font_provider), 0)
            + COALESCE(LENGTH(appearance_background_url), 0)
            + COALESCE(LENGTH(appearance_background_kind), 0)
            + COALESCE(LENGTH(appearance_align), 0)
         FROM users",
    )
    .fetch_all(db.pool())
    .await?;
    for (id, username, display_name, bytes) in profile_rows {
        entries.insert(
            id,
            Entry {
                username,
                display_name,
                bytes,
                listens: 0,
            },
        );
    }

    let listen_rows: Vec<(String, i64, i64)> = sqlx::query_as(
        "SELECT user_id,
            COALESCE(SUM(
                COALESCE(LENGTH(raw_artist), 0) + COALESCE(LENGTH(raw_track), 0)
                + COALESCE(LENGTH(raw_album), 0)
                + COALESCE(LENGTH(raw_album_artist), 0)
                + COALESCE(LENGTH(source), 0) + COALESCE(LENGTH(client), 0)
                + COALESCE(LENGTH(additional), 0)
                + COALESCE(LENGTH(recording_id), 0)
                + COALESCE(LENGTH(dedupe_key), 0)
            ), 0),
            COUNT(*)
         FROM listens GROUP BY user_id",
    )
    .fetch_all(db.pool())
    .await?;
    for (user_id, bytes, count) in listen_rows {
        if let Some(entry) = entries.get_mut(&user_id) {
            entry.bytes += bytes;
            entry.listens = count;
        }
    }

    const SUMS: &[&str] = &[
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(artist), 0) + COALESCE(LENGTH(track), 0)
            + COALESCE(LENGTH(recording_id), 0)), 0)
         FROM loves GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(artist), 0) + COALESCE(LENGTH(track), 0)
            + COALESCE(LENGTH(album), 0)), 0)
         FROM nowplaying GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(name), 0) + COALESCE(LENGTH(field), 0)
            + COALESCE(LENGTH(pattern), 0) + COALESCE(LENGTH(action), 0)
            + COALESCE(LENGTH(replacement), 0)), 0)
         FROM user_rules GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(entity_type), 0)
            + COALESCE(LENGTH(entity_artist), 0)
            + COALESCE(LENGTH(entity_name), 0) + COALESCE(LENGTH(tag), 0)), 0)
         FROM user_tags GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(kind), 0) + COALESCE(LENGTH(config), 0)), 0)
         FROM destinations GROUP BY user_id",
        "SELECT d.user_id, COALESCE(SUM(COALESCE(LENGTH(q.payload), 0)), 0)
         FROM delivery_queue q JOIN destinations d ON d.id = q.destination_id
         GROUP BY d.user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(source), 0) + COALESCE(LENGTH(status), 0)
            + COALESCE(LENGTH(checkpoint), 0) + COALESCE(LENGTH(report), 0)), 0)
         FROM imports GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(day), 0) + COALESCE(LENGTH(artist), 0)
            + COALESCE(LENGTH(track), 0)), 0)
         FROM aggregate_daily GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(kind), 0) + COALESCE(LENGTH(text), 0)), 0)
         FROM notifications GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(genres_json), 0)
            + COALESCE(LENGTH(artists_json), 0)), 0)
         FROM recommendation_seeds GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(model), 0) + COALESCE(LENGTH(vector_json), 0)), 0)
         FROM recommendation_profiles GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(COALESCE(LENGTH(response_json), 0)), 0)
         FROM recommendation_cache GROUP BY user_id",
        "SELECT owner_id, COALESCE(SUM(
            COALESCE(LENGTH(name), 0) + COALESCE(LENGTH(redirect_uris), 0)), 0)
         FROM oauth_clients GROUP BY owner_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(redirect_uri), 0) + COALESCE(LENGTH(challenge), 0)
            + COALESCE(LENGTH(scopes), 0)), 0)
         FROM oauth_codes GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(label), 0) + COALESCE(LENGTH(prefix), 0)
            + COALESCE(LENGTH(scopes), 0)), 0)
         FROM api_keys GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(label), 0) + COALESCE(LENGTH(scopes), 0)), 0)
         FROM personal_access_tokens GROUP BY user_id",
        "SELECT user_id, COALESCE(SUM(
            COALESCE(LENGTH(action), 0) + COALESCE(LENGTH(detail), 0)), 0)
         FROM audit_log WHERE user_id IS NOT NULL GROUP BY user_id",
    ];
    for sql in SUMS {
        for (user_id, bytes) in byte_sums(db, sql).await? {
            if let Some(entry) = entries.get_mut(&user_id) {
                entry.bytes += bytes;
            }
        }
    }

    let mut out: Vec<UserStorageUsage> = entries
        .into_iter()
        .map(|(user_id, entry)| UserStorageUsage {
            user_id,
            username: entry.username,
            display_name: entry.display_name,
            bytes: entry.bytes,
            listens: entry.listens,
        })
        .collect();
    out.sort_by(|a, b| b.bytes.cmp(&a.bytes).then(a.username.cmp(&b.username)));
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{schema, users};

    async fn memory_db() -> Db {
        let db = Db::connect("sqlite::memory:").await.unwrap();
        schema::setup_sqlite(&db).await.unwrap();
        db
    }

    #[tokio::test]
    async fn storage_ranks_heavier_accounts_first() {
        let db = memory_db().await;
        let light = users::create_user(&db, "light", "Light", "password123", "user")
            .await
            .unwrap();
        let heavy = users::create_user_with_avatar(
            &db,
            "heavy",
            "Heavy",
            "password123",
            "user",
            Some(&format!("data:image/png;base64,{}", "a".repeat(2000))),
        )
        .await
        .unwrap();
        for i in 0..3 {
            sqlx::query(
                "INSERT INTO listens
                    (id, user_id, listened_at, raw_artist, raw_track, source,
                     dedupe_key, created_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
            )
            .bind(format!("listen-{i}"))
            .bind(&heavy.id)
            .bind(1_700_000_000_i64 + i)
            .bind("Slowdive")
            .bind("Alison")
            .bind("test")
            .bind(format!("dedupe-{i}"))
            .bind(1_700_000_000_i64)
            .execute(db.pool())
            .await
            .unwrap();
        }

        let usage = user_storage_usage(&db).await.unwrap();
        assert_eq!(usage.len(), 2);
        assert_eq!(usage[0].user_id, heavy.id);
        assert_eq!(usage[0].listens, 3);
        assert_eq!(usage[1].user_id, light.id);
        assert_eq!(usage[1].listens, 0);
        assert!(
            usage[0].bytes > usage[1].bytes,
            "avatar + listens should outweigh an empty profile"
        );
        assert!(
            usage[0].bytes >= 2000,
            "data-URL avatar alone is 2000+ chars, got {}",
            usage[0].bytes
        );
    }
}
