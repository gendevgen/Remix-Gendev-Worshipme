import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export function resolveFfmpegBinary(): string {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  const windowsCandidates = [
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
    'C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe',
  ];
  if (process.platform === 'win32') {
    for (const candidate of windowsCandidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return 'ffmpeg';
}

export function isWebpBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

export function isWebmBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  );
}

export async function convertImageBufferToWebp(inputBuf: Buffer, sourceExt = 'png'): Promise<Buffer> {
  if (isWebpBuffer(inputBuf)) {
    return inputBuf;
  }

  const workDir = path.join(os.tmpdir(), `worshipme-webp-${crypto.randomUUID()}`);
  fs.mkdirSync(workDir, { recursive: true });
  const cleanExt = sourceExt.replace(/[^a-z0-9]/gi, '') || 'png';
  const inputPath = path.join(workDir, `input.${cleanExt}`);
  const outputPath = path.join(workDir, 'output.webp');

  try {
    fs.writeFileSync(inputPath, inputBuf);
    await execFileAsync(
      resolveFfmpegBinary(),
      ['-y', '-i', inputPath, '-c:v', 'libwebp', '-quality', '90', '-preset', 'picture', outputPath],
      { timeout: 60000 }
    );
    return fs.readFileSync(outputPath);
  } catch (err) {
    throw new Error(
      `Gagal mengonversi gambar ke format .webp via FFmpeg: ${err instanceof Error ? err.message : String(err)}`
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

export async function convertVideoBufferToWebm(inputBuf: Buffer, sourceExt = 'mp4', mimeType = ''): Promise<Buffer> {
  if (mimeType.includes('webm') && isWebmBuffer(inputBuf)) {
    return inputBuf;
  }

  const workDir = path.join(os.tmpdir(), `worshipme-webm-${crypto.randomUUID()}`);
  fs.mkdirSync(workDir, { recursive: true });
  const cleanExt = sourceExt.replace(/[^a-z0-9]/gi, '') || 'mp4';
  const inputPath = path.join(workDir, `input.${cleanExt}`);
  const outputPath = path.join(workDir, 'output.webm');

  try {
    fs.writeFileSync(inputPath, inputBuf);
    await execFileAsync(
      resolveFfmpegBinary(),
      [
        '-y',
        '-i',
        inputPath,
        '-c:v',
        'libvpx-vp9',
        '-crf',
        '31',
        '-b:v',
        '0',
        '-deadline',
        'realtime',
        '-cpu-used',
        '4',
        '-row-mt',
        '1',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'libopus',
        '-b:a',
        '128k',
        outputPath,
      ],
      { timeout: 180000 }
    );
    return fs.readFileSync(outputPath);
  } catch (err) {
    throw new Error(
      `Gagal mengonversi video ke format .webm via FFmpeg: ${err instanceof Error ? err.message : String(err)}`
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
