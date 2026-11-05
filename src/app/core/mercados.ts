import { Injectable, computed, inject } from '@angular/core';
import { EstadoMercado, Mercado } from './modelos';
import { Reloj } from './reloj';

// Provisional hasta conectar GET /api/mercados (ms02): horario regular de NYSE y
// NASDAQ calculado en el navegador, sin feriados ni horarios especiales. LSE, TSE
// y ASX dependen de la decisión D1.
const HORARIOS = [
  {
    codigo: 'NYSE',
    nombre: 'cat.ciudad.nuevaYork',
    zonaHoraria: 'America/New_York',
    apertura: '09:30',
    cierre: '16:00',
  },
  {
    codigo: 'NASDAQ',
    nombre: 'cat.ciudad.nuevaYork',
    zonaHoraria: 'America/New_York',
    apertura: '09:30',
    cierre: '16:00',
  },
] as const;

@Injectable({ providedIn: 'root' })
export class Mercados {
  private readonly reloj = inject(Reloj);

  readonly lista = computed<Mercado[]>(() =>
    HORARIOS.map((h) => ({
      ...h,
      estado: estadoMercado(this.reloj.ahora(), h.zonaHoraria, h.apertura, h.cierre),
    })),
  );
}

/** Abierto de lunes a viernes entre apertura y cierre, en la hora local del mercado. */
export function estadoMercado(
  fecha: Date,
  zonaHoraria: string,
  apertura: string,
  cierre: string,
): EstadoMercado {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: zonaHoraria,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(fecha);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  if (parte('weekday') === 'Sat' || parte('weekday') === 'Sun') {
    return 'cerrado';
  }
  const hora = `${parte('hour')}:${parte('minute')}`;
  return hora >= apertura && hora < cierre ? 'abierto' : 'cerrado';
}
