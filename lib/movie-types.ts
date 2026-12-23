export type Scene = { memoryId: string; photoId?: string; caption: string; seconds: number };
export type Movie = {
  _id: string;
  title: string;
  scenes: Scene[];
  style: string;
  ratio: string;
  status: string;
  progress: number;
  error?: string;
  duration: number;
};
export const styles = ['Romantic', 'Cinematic', 'Vintage', 'Happy'];
export const ratios = ['16:9', '9:16', '1:1'];
