import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

self.onmessage = async ({ data }: MessageEvent<{ indices: Uint32Array; positions: Float32Array }>) => {
  try {
    await MeshoptSimplifier.ready;
    const { indices, positions } = data;
    const [simplified] = MeshoptSimplifier.simplify(indices, positions, 3, 3 * 16000, 0.004);
    self.postMessage(simplified, { transfer: [simplified.buffer] });
  } catch {
    self.postMessage(null);
  }
};