// Punto de entrada: construye las dependencias (capa data → service → api) y arranca la app.
import { CONFIG } from './config.js';
import { SupabaseApi } from './data/source/SupabaseApi.js';
import { SupabaseRealtime } from './data/source/SupabaseRealtime.js';
import { SupabaseUserRepository } from './data/repository/SupabaseUserRepository.js';
import { SupabasePhotoRepository } from './data/repository/SupabasePhotoRepository.js';
import { SupabaseScoreRepository } from './data/repository/SupabaseScoreRepository.js';
import { SupabaseWifiRepository } from './data/repository/SupabaseWifiRepository.js';
import { SupabaseInviteRepository } from './data/repository/SupabaseInviteRepository.js';
import { SupabaseDietRepository } from './data/repository/SupabaseDietRepository.js';
import { SupabaseVideoRepository } from './data/repository/SupabaseVideoRepository.js';
import { LocalUserRepository } from './data/repository/LocalUserRepository.js';
import { LocalPhotoRepository } from './data/repository/LocalPhotoRepository.js';
import { LocalScoreRepository } from './data/repository/LocalScoreRepository.js';
import { LocalWifiRepository } from './data/repository/LocalWifiRepository.js';
import { LocalInviteRepository } from './data/repository/LocalInviteRepository.js';
import { LocalDietRepository } from './data/repository/LocalDietRepository.js';
import { LocalVideoRepository } from './data/repository/LocalVideoRepository.js';
import { IndexedDbUploadQueueRepository } from './data/repository/IndexedDbUploadQueueRepository.js';
import { AuthService } from './service/AuthService.js';
import { PhotoService } from './service/PhotoService.js';
import { GameService } from './service/GameService.js';
import { GuestService } from './service/GuestService.js';
import { WeddingService } from './service/WeddingService.js';
import { WifiService } from './service/WifiService.js';
import { UploadService } from './service/UploadService.js';
import { InviteService } from './service/InviteService.js';
import { DietService } from './service/DietService.js';
import { VideoService } from './service/VideoService.js';
import { PendingVideo } from './domain/model/PendingVideo.js';
import { AppController } from './api/AppController.js';
import { disableZoom } from './api/noZoom.js';

function createRepositories() {
  const { url, anonKey } = CONFIG.supabase;
  if (url && anonKey) {
    const api = new SupabaseApi({ url, anonKey });
    const realtime = new SupabaseRealtime({ url, anonKey });
    return {
      localMode: false,
      users: new SupabaseUserRepository(api),
      photos: new SupabasePhotoRepository(api, realtime),
      videos: new SupabaseVideoRepository(api, realtime),
      scores: new SupabaseScoreRepository(api),
      wifi: new SupabaseWifiRepository(api),
      invites: new SupabaseInviteRepository(api),
      diets: new SupabaseDietRepository(api),
    };
  }
  const users = new LocalUserRepository();
  return {
    localMode: true,
    users,
    photos: new LocalPhotoRepository(users),
    scores: new LocalScoreRepository(),
    wifi: new LocalWifiRepository(users),
    invites: new LocalInviteRepository(users),
    diets: new LocalDietRepository(users),
    videos: new LocalVideoRepository(users),
  };
}

const repos = createRepositories();
const wedding = new WeddingService(CONFIG);
const auth = new AuthService(repos.users);
const guestService = new GuestService(repos.users, auth);
const uploadService = new UploadService(new IndexedDbUploadQueueRepository(), repos.photos, auth);
// Vídeos de "Esta es mi primera copa": misma cola sin conexión, en su propio espacio del móvil.
const videoUploads = new UploadService(new IndexedDbUploadQueueRepository({ name: 'video-upload', Model: PendingVideo }), repos.videos, auth, { Model: PendingVideo });
videoUploads.start();
// La web no se recarga por una actualización mientras esto sea verdad (ver index.html).
window.bodaBusy = () => uploadService.busy || videoUploads.busy
  || !!document.querySelector('.copa-recorder, .copa-preview, .uploading');

disableZoom();

const app = new AppController({
  config: CONFIG,
  localMode: repos.localMode,
  wedding,
  auth,
  photoService: new PhotoService(repos.photos, auth, wedding),
  uploadService,
  gameService: new GameService(repos.scores, auth),
  guestService,
  inviteService: new InviteService(repos.invites, auth, guestService),
  dietService: new DietService(repos.diets, auth),
  videoService: new VideoService(repos.videos, auth, videoUploads),
  videoUploads,
  wifiService: new WifiService(repos.wifi, auth, CONFIG),
});

app.start(document.getElementById('app'));
