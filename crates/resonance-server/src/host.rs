//! VPS host statistics for the admin panel.
//!
//! Best-effort Linux readings (`/proc`, `df`) plus the live database size.
//! Every field is optional: anything unreadable degrades to `null` instead
//! of failing the request. Pure parsing helpers are unit-tested; I/O lives
//! in [`gather`].

use resonance_db::db::{Db, Dialect};

/// Point-in-time host numbers; `None` means that reading was unavailable.
#[derive(Debug, Default, Clone, Copy)]
pub struct HostStats {
    pub cpu_count: Option<u64>,
    pub load_1: Option<f64>,
    pub load_5: Option<f64>,
    pub load_15: Option<f64>,
    pub memory_total_bytes: Option<u64>,
    pub memory_available_bytes: Option<u64>,
    pub disk_total_bytes: Option<u64>,
    pub disk_available_bytes: Option<u64>,
    pub db_bytes: Option<i64>,
    pub uptime_seconds: Option<u64>,
}

fn parse_kb_line(meminfo: &str, key: &str) -> Option<u64> {
    let rest = meminfo
        .lines()
        .find(|line| line.starts_with(key))?
        .strip_prefix(key)?;
    let number: String = rest
        .trim()
        .strip_suffix("kB")
        .unwrap_or(rest.trim())
        .chars()
        .filter(|c| c.is_ascii_digit())
        .collect();
    if number.is_empty() {
        return None;
    }
    number.parse::<u64>().ok().map(|kb| kb * 1024)
}

fn parse_loadavg(text: &str) -> Option<(f64, f64, f64)> {
    let mut parts = text.split_whitespace();
    let load = |part: Option<&str>| part?.parse::<f64>().ok();
    Some((
        load(parts.next())?,
        load(parts.next())?,
        load(parts.next())?,
    ))
}

fn parse_uptime(text: &str) -> Option<u64> {
    text.split_whitespace()
        .next()?
        .parse::<f64>()
        .ok()
        .map(|secs| secs as u64)
}

/// Parse `df -B1 --output=size,avail,target <path>`: second line holds the
/// numbers, the mount target (which may contain spaces) is trailing.
fn parse_df(text: &str) -> Option<(u64, u64)> {
    let line = text.lines().nth(1)?;
    let mut numbers = line
        .split_whitespace()
        .filter_map(|field| field.parse::<u64>().ok());
    Some((numbers.next()?, numbers.next()?))
}

async fn database_bytes(db: &Db) -> Option<i64> {
    match db.dialect() {
        Dialect::Postgres => sqlx::query_scalar("SELECT pg_database_size(current_database())")
            .fetch_one(db.pool())
            .await
            .ok(),
        Dialect::Sqlite => {
            let pages: i64 = sqlx::query_scalar("PRAGMA page_count")
                .fetch_one(db.pool())
                .await
                .ok()?;
            let size: i64 = sqlx::query_scalar("PRAGMA page_size")
                .fetch_one(db.pool())
                .await
                .ok()?;
            Some(pages.saturating_mul(size))
        }
    }
}

fn disk_bytes() -> Option<(u64, u64)> {
    let output = std::process::Command::new("df")
        .args(["-B1", "--output=size,avail,target", "/"])
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    parse_df(&String::from_utf8_lossy(&output.stdout))
}

/// Read every host number, substituting `None` for whatever is unavailable.
pub async fn gather(db: &Db) -> HostStats {
    let meminfo = std::fs::read_to_string("/proc/meminfo").unwrap_or_default();
    let loadavg = std::fs::read_to_string("/proc/loadavg").unwrap_or_default();
    let uptime = std::fs::read_to_string("/proc/uptime").unwrap_or_default();
    let (load_1, load_5, load_15) = parse_loadavg(&loadavg)
        .map(|(a, b, c)| (Some(a), Some(b), Some(c)))
        .unwrap_or((None, None, None));
    let (disk_total_bytes, disk_available_bytes) = disk_bytes()
        .map(|(total, avail)| (Some(total), Some(avail)))
        .unwrap_or((None, None));
    HostStats {
        cpu_count: std::thread::available_parallelism()
            .ok()
            .map(|n| n.get() as u64),
        load_1,
        load_5,
        load_15,
        memory_total_bytes: parse_kb_line(&meminfo, "MemTotal:"),
        memory_available_bytes: parse_kb_line(&meminfo, "MemAvailable:"),
        disk_total_bytes,
        disk_available_bytes,
        db_bytes: database_bytes(db).await,
        uptime_seconds: parse_uptime(&uptime),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MEMINFO: &str =
        "MemTotal:        4024548 kB\nMemFree:          512000 kB\nMemAvailable:    3212340 kB\n";

    #[test]
    fn meminfo_parses_kilobytes_to_bytes() {
        assert_eq!(parse_kb_line(MEMINFO, "MemTotal:"), Some(4024548 * 1024));
        assert_eq!(
            parse_kb_line(MEMINFO, "MemAvailable:"),
            Some(3212340 * 1024)
        );
        assert_eq!(parse_kb_line(MEMINFO, "SwapTotal:"), None);
    }

    #[test]
    fn loadavg_and_uptime_parse() {
        assert_eq!(
            parse_loadavg("0.12 0.08 0.05 2/500 12345\n"),
            Some((0.12, 0.08, 0.05))
        );
        assert_eq!(parse_loadavg("garbage\n"), None);
        assert_eq!(parse_uptime("12345.67 89101.23\n"), Some(12345));
        assert_eq!(parse_uptime("garbage\n"), None);
    }

    #[test]
    fn df_output_parses() {
        let df = "     1B-blocks      Avail Target\n1050894336  812345678 /\n";
        assert_eq!(parse_df(df), Some((1050894336, 812345678)));
        assert_eq!(parse_df("only a header\n"), None);
    }
}
