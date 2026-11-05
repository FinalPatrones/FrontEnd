import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { Subscription } from 'rxjs';

const MARCA = 'Acciones UD';

/**
 * El `title` de cada ruta es una clave (i18n → titulos). Se traduce, se le agrega
 * "· Acciones UD" y se vuelve a poner cuando cambia el idioma.
 */
@Injectable({ providedIn: 'root' })
export class TituloTraducido extends TitleStrategy {
  private readonly titulo = inject(Title);
  private readonly transloco = inject(TranslocoService);
  private suscripcion?: Subscription;

  override updateTitle(estado: RouterStateSnapshot): void {
    const clave = this.buildTitle(estado);
    this.suscripcion?.unsubscribe();
    if (!clave) {
      return;
    }
    this.suscripcion = this.transloco
      .selectTranslate<string>(clave)
      .subscribe((texto) => this.titulo.setTitle(texto === MARCA ? MARCA : `${texto} · ${MARCA}`));
  }
}
