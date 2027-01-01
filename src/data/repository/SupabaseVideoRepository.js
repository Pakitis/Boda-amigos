import { VideoRepository } from '../../domain/repository/VideoRepository.js';
import { Video } from '../../domain/model/Video.js';

const BUCKET = 'videos';
const COLUMNS = 'id,path,poster_path,uploaded_by,uploaded_by_name,created_at,duration,width,height';
const videoExt = (blob) => (blob.type.includes('webm') ? 'webm' : blob.type.includes('quicktime') ? 'mov' : 'mp4');
const imageExt = (blob) => (blob.type === 'image/webp' ? 'webp' : 'jpg');

export class SupabaseVideoRepository extends VideoRepository {
  constructor(api, realtime) { super(); this.api = api; this.realtime = realtime; }

  #toVideo(r) {
    return new Video({
      id: r.id,
      url: this.api.publicUrl(BUCKET, r.path),
      posterUrl: r.poster_path ? this.api.publicUrl(BUCKET, r.poster_path) : '',
      uploadedBy: r.uploaded_by,
      uploadedByName: r.uploaded_by_name,
      createdAt: r.created_at,
      duration: r.duration,
      width: r.width,
      height: r.height,
    });
  }

  async page({ limit = 30, before } = {}) {
    const q = new URLSearchParams({ select: COLUMNS, order: 'created_at.desc', limit: String(limit) });
    if (before) q.append('created_at', `lt.${before.toISOString()}`);
    return (await this.api.get(`/rest/v1/videos?${q}`)).map((r) => this.#toVideo(r));
  }

  async add(token, { id, video, poster, duration, width, height }) {
    const path = `${id}.${videoExt(video)}`;
    const posterPath = `${id}_portada.${imageExt(poster)}`;
    // Si un intento anterior se cortó a medias, el archivo ya está subido: no se vuelve a enviar.
    const upload = async (p, blob) => {
      if (await this.api.exists(BUCKET, p)) return;
      await this.api.upload(BUCKET, p, blob).catch((e) => {
        if (!/exists|duplicate/i.test(e.message)) throw e;
      });
    };
    await Promise.all([upload(path, video), upload(posterPath, poster)]);
    await this.api.rpc('add_video', {
      p_token: token, p_id: id, p_path: path, p_poster_path: posterPath,
      p_duration: Math.round(duration * 100) / 100,
      p_width: Math.round(width) || null, p_height: Math.round(height) || null,
    });
  }

  async remove(token, videoId) {
    await this.api.rpc('delete_video', { p_token: token, p_id: videoId });
  }

  subscribe(listener) {
    if (!this.realtime) return () => {};
    return this.realtime.subscribe('videos', ({ type, record, old }) => {
      if (type === 'INSERT' && record) listener({ type: 'added', video: this.#toVideo(record) });
      if (type === 'DELETE' && old?.id) listener({ type: 'removed', id: old.id });
    });
  }
}
