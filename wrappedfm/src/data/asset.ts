import {staticFile} from 'remotion';

// Art/audio arrive as remote https URLs on the web (Apple Music / Last.fm)
// but as local public/ paths in Remotion renders. Pass remotes through
// untouched; local paths keep the classic staticFile behavior.
export function resolveAsset(p: string): string {
  if (/^(https?:|data:|blob:)/.test(p)) return p;
  return staticFile(p);
}
