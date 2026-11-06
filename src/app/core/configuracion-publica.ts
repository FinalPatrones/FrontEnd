import { Injectable, signal } from '@angular/core';

/**
 * Configuración que se decide al desplegar, sin recompilar: el contenedor publica
 * `/config.json` a partir de sus variables de entorno (`TELEGRAM_ACTIVO`, ver
 * `nginx.conf`). Sin ese archivo o si falla, cada función queda apagada.
 */
@Injectable({ providedIn: 'root' })
export class ConfiguracionPublica {
  private readonly telegram = signal(false);

  /** Muestra u oculta todo lo de Telegram en la aplicación. */
  readonly telegramActivo = this.telegram.asReadonly();

  /** No usa `HttpClient`: es pública y un fallo no debe pasar por los interceptores. */
  async cargar(): Promise<void> {
    try {
      const respuesta = await fetch('/config.json', { cache: 'no-store' });
      if (respuesta.ok) {
        const valores = (await respuesta.json()) as { telegramActivo?: unknown };
        this.telegram.set(String(valores.telegramActivo).trim().toLowerCase() === 'true');
      }
    } catch {
      this.telegram.set(false);
    }
  }
}
