import sharp from 'sharp';

const PIXEL_TOLERANCE = 32;
const MAX_DIFFERENT_SHARE = 0.0005;

export interface ImageDifference {
  meanDifference: number;
  differentShare: number;
  matches: boolean;
}

function decode(input: string | Buffer) {
  return sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
}

export async function compareImages(
  reference: string | Buffer,
  candidate: string | Buffer,
): Promise<ImageDifference> {
  const [expected, actual] = await Promise.all([
    decode(reference),
    decode(candidate),
  ]);
  const { width, height, channels } = expected.info;
  if (actual.info.width !== width || actual.info.height !== height) {
    return { meanDifference: 255, differentShare: 1, matches: false };
  }
  let total = 0;
  let different = 0;
  for (let pixel = 0; pixel < expected.data.length; pixel += channels) {
    let largest = 0;
    for (let channel = pixel; channel < pixel + channels; channel += 1) {
      const gap = Math.abs(expected.data[channel] - actual.data[channel]);
      total += gap;
      largest = Math.max(largest, gap);
    }
    different += largest > PIXEL_TOLERANCE ? 1 : 0;
  }
  const differentShare = different / (width * height);
  return {
    meanDifference: total / expected.data.length,
    differentShare,
    matches: differentShare <= MAX_DIFFERENT_SHARE,
  };
}
