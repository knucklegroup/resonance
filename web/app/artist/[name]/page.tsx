"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { blankProfile, formatBirthDetail, loadArtistProfile, type ArtistProfile } from "@/lib/artist";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function fmt(n: number | null | undefined): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-US");
}

export default function ArtistPage() {
  const params = useParams<{ name: string }>();
  const name = decodeURIComponent(Array.isArray(params.name) ? params.name[0] : params.name ?? "");
  const { session } = useAuth();
  const [profile, setProfile] = useState<ArtistProfile>(() => blankProfile(name));
  const [plays, setPlays] = useState<number | null>(null);
  const [bioOpen, setBioOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setProfile(blankProfile(name));
    setPlays(null);
    setBioOpen(false);
    setPreview(null);
    void loadArtistProfile(name, (next) => {
      if (live) setProfile({ ...next });
    });
    return () => {
      live = false;
    };
  }, [name]);

  useEffect(() => {
    if (!session) return;
    let live = true;
    (async () => {
      try {
        const data = await api<{ items: { name: string; plays: number }[] }>(
          `/api/v1/users/${encodeURIComponent(session.username)}/stats/artists?limit=5000`,
          session.token,
        );
        if (!live) return;
        const row = (data.items ?? []).find(
          (r) => r.name.toLowerCase().trim() === profile.name.toLowerCase().trim() ||
            r.name.toLowerCase().trim() === name.toLowerCase().trim(),
        );
        setPlays(row ? row.plays : 0);
      } catch {
        if (live) setPlays(null);
      }
    })();
    return () => {
      live = false;
    };
  }, [session, name, profile.name]);

  const loading = profile.loadState === "loading";
  const facts = profile.facts;
  const born = formatBirthDetail(facts.birthDate ?? null, facts.deathDate ?? null);
  const factCells: { label: string; value: string | null }[] = [
    { label: "Real name", value: facts.realName ?? null },
    { label: profile.facts.deathDate ? "Died" : "Born", value: born },
    { label: "Hometown", value: facts.hometown ?? null },
    { label: "Known as", value: facts.knownAs ?? null },
  ].filter((c) => c.value);

  return (
    <div className="flex flex-col gap-6">
      {/* Header: cover banner, avatar, name, plays pill, genre chips */}
      <div className="relative overflow-hidden rounded-xl border">
        {profile.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={profile.imageUrl}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover blur-2xl brightness-50 saturate-150"
          />
        ) : (
          <div className="absolute inset-0 bg-muted" />
        )}
        <div className="relative flex items-end gap-4 p-5">
          <Avatar className="h-24 w-24 border-2 border-background shadow-lg">
            {profile.imageUrl ? <AvatarImage src={profile.imageUrl} alt={profile.name} /> : null}
            <AvatarFallback className="text-3xl">
              {(profile.name || "?").slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-heading text-3xl font-bold text-white drop-shadow">
              {loading ? <Skeleton className="h-8 w-56" /> : profile.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {session ? (
                <Badge variant="secondary">
                  {plays === null ? "…" : plays === 0 ? "Not in your library yet" : `You: ${fmt(plays)} plays`}
                </Badge>
              ) : null}
              {profile.fanCount !== null && profile.fanCount !== undefined ? (
                <Badge variant="outline" className="text-white/90">{fmt(profile.fanCount)} fans</Badge>
              ) : null}
              {(facts.genres ?? []).map((g) => (
                <Badge key={g} variant="outline" className="text-white/90">{g}</Badge>
              ))}
            </div>
          </div>
        </div>
      </div>

      {profile.statusMessage && profile.loadState !== "loading" ? (
        <p className="text-sm text-muted-foreground">{profile.statusMessage}</p>
      ) : null}

      {/* Facts + bio */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Facts &amp; bio</CardTitle>
          {facts.facts.length > 0 ? (
            <CardDescription>{facts.facts.join(" · ")}</CardDescription>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {loading && factCells.length === 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}
            </div>
          ) : factCells.length > 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {factCells.map((c) => (
                <div key={c.label} className="rounded-lg border p-3">
                  <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
                    {c.label}
                  </p>
                  <p className="mt-1 text-sm font-semibold">{c.value}</p>
                </div>
              ))}
            </div>
          ) : null}
          {facts.bio ? (
            <div>
              <p className={`text-sm leading-relaxed text-muted-foreground ${bioOpen ? "" : "line-clamp-3"}`}>
                {facts.bio}
              </p>
              <Button variant="link" className="h-auto p-0 text-sm" onClick={() => setBioOpen((v) => !v)}>
                {bioOpen ? "Show less" : "Read more"}
              </Button>
            </div>
          ) : loading ? (
            <Skeleton className="h-16" />
          ) : null}
        </CardContent>
      </Card>

      {/* Tabs: Popular / Releases / Similar */}
      <Tabs defaultValue="popular" className="w-full">
        <TabsList>
          <TabsTrigger value="popular">Popular</TabsTrigger>
          <TabsTrigger value="releases">Releases</TabsTrigger>
          <TabsTrigger value="similar">Similar</TabsTrigger>
        </TabsList>
        <TabsContent value="popular" className="mt-3">
          <Card>
            <CardContent className="flex flex-col gap-1 p-2">
              {loading && profile.topTracks.length === 0 ? (
                [0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)
              ) : profile.topTracks.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground">No top tracks found.</p>
              ) : (
                profile.topTracks.slice(0, 10).map((t, i) => (
                  <div key={`${t.title}-${i}`} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted">
                    <span className="w-6 shrink-0 text-right font-mono text-sm text-muted-foreground">{i + 1}</span>
                    {t.art ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={t.art} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.title}</p>
                    </div>
                    {t.preview ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setPreview((p) => (p === t.preview ? null : (t.preview as string)))}
                      >
                        {preview === t.preview ? "Stop" : "Play"}
                      </Button>
                    ) : null}
                  </div>
                ))
              )}
              {preview ? (
                <audio key={preview} src={preview} autoPlay controls className="mt-2 w-full" />
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="releases" className="mt-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {loading && profile.releases.length === 0 ? (
              [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="aspect-square" />)
            ) : profile.releases.length === 0 ? (
              <p className="col-span-full text-sm text-muted-foreground">No releases found.</p>
            ) : (
              profile.releases.map((r, i) => (
                <Link
                  key={`${r.title}-${i}`}
                  href={`/search?q=${encodeURIComponent(`${profile.name} - ${r.title}`)}`}
                  className="group overflow-hidden rounded-lg border"
                >
                  {r.art ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.art} alt={r.title} className="aspect-square w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center bg-muted text-3xl font-bold">
                      {(r.title || "?").slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="p-2">
                    <p className="truncate text-sm font-medium group-hover:underline">{r.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {[r.kind, r.year ? String(r.year) : null].filter(Boolean).join(" · ") || " "}
                    </p>
                  </div>
                </Link>
              ))
            )}
          </div>
        </TabsContent>
        <TabsContent value="similar" className="mt-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {loading && profile.related.length === 0 ? (
              [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-16" />)
            ) : profile.related.length === 0 ? (
              <p className="col-span-full text-sm text-muted-foreground">No similar artists found.</p>
            ) : (
              profile.related.map((a) => (
                <Link
                  key={a.name}
                  href={`/artist/${encodeURIComponent(a.name)}`}
                  className="flex items-center gap-3 rounded-lg border p-2 hover:bg-muted"
                >
                  <Avatar className="h-10 w-10">
                    {a.art ? <AvatarImage src={a.art} alt={a.name} /> : null}
                    <AvatarFallback>{(a.name || "?").slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <p className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">{a.name}</p>
                </Link>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
