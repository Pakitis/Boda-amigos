import { TimelineEvent } from '../domain/model/TimelineEvent.js';

export class WeddingService {
  constructor(config) {
    this.config = config;
    this.start = new Date(config.weddingDate);
    this.end = new Date(config.weddingEnd);
  }

  isOver(now = new Date()) { return now >= this.end; }

  /** Los invitados (no administradores) solo ven la cuenta atrás hasta que empieza la boda. */
  isLockedFor(user, now = new Date()) { return Boolean(user) && !user.isAdmin && now < this.start; }

  /** Archivo de calendario (.ics) con la boda, para guardarla en el móvil. */
  calendarFile() {
    const f = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const { coupleNames, venueName = '', venueAddress = '' } = this.config;
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//boda//ES', 'BEGIN:VEVENT',
      `UID:boda-${f(this.start)}@boda`, `DTSTAMP:${f(new Date())}`,
      `DTSTART:${f(this.start)}`, `DTEND:${f(this.end)}`,
      `SUMMARY:Boda de ${coupleNames}`,
      `LOCATION:${[venueName, venueAddress].filter(Boolean).join(', ')}`,
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:¡Mañana es la boda!', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
  }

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

  /** Cronología de la pareja, de lo más antiguo a lo más reciente (definida en config.js). */
  timeline() {
    return (this.config.timeline || []).map((e) => new TimelineEvent(e));
  }
}
