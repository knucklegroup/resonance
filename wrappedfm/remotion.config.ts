import {Config} from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer('swangle');

// GPU encoding via NVENC (e.g. RTX 3050), opt-in with REMOTION_NVENC=1.
// Remotion 4.0's --hardware-acceleration only maps to macOS VideoToolbox,
// so on Linux we swap the encoder directly: libx264 -> h264_nvenc
// (-crf becomes -cq, the NVENC equivalent). Default stays libx264 so
// renders keep working on machines without NVIDIA.
if (process.env.REMOTION_NVENC === '1') {
  Config.overrideFfmpegCommand(({args}: {type: 'pre-stitcher' | 'stitcher'; args: string[]}) => {
    const out: string[] = [];
    for (let i = 0; i < args.length; i++) {
      if (args[i] === 'libx264') {
        out.push('h264_nvenc');
        continue;
      }
      if (args[i] === 'libx265') {
        out.push('hevc_nvenc');
        continue;
      }
      if (args[i] === '-crf') {
        out.push('-cq', args[i + 1]);
        i++;
        continue;
      }
      out.push(args[i]);
    }
    return out;
  });
}
