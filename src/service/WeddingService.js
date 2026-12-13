export class WeddingService {
  constructor(config) {
    this.config = config;
    this.start = new Date(config.weddingDate);
    this.end = new Date(config.weddingEnd);
  }

  isOver(now = new Date()) { return now >= this.end; }

  countdown(now = new Date()) {
    const diff = Math.max(0, this.start - now);
    return {
      days: Math.floor(diff / 86_400_000),
      hours: Math.floor(diff / 3_600_000) % 24,
      minutes: Math.floor(diff / 60_000) % 60,
      seconds: Math.floor(diff / 1000) % 60,
      started: diff === 0,
    };
  }

  formattedDate() {
    const s = this.start.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  formattedTime(date = this.start) {
    return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) + ' h';
  }

  formattedEnd() {
    return this.end.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) + ', ' + this.formattedTime(this.end);
  }
}
