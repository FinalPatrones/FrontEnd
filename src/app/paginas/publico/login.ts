import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MENUS } from '../../core/menus';
import { Rol } from '../../core/modelos';
import { RUTA_INICIAL, Sesion } from '../../core/sesion';

/**
 * UI-PUB-05 · Inicio de sesión.
 * Provisional: mientras ms01 no exponga POST /api/auth/login y el MFA (UI-PUB-06),
 * entra sin contraseña con el rol elegido para poder navegar todas las divisiones.
 * La autorización real siempre la hará el backend.
 */
@Component({
  selector: 'aud-login',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="tarjeta">
      <h1>Iniciar sesión</h1>
      <div class="aviso">Acceso de demostración: ms01 aún no expone /api/auth/login.</div>
      <form (ngSubmit)="entrar()">
        <label>
          <span class="etiqueta">Nombre</span>
          <input name="nombre" [(ngModel)]="nombre" required autocomplete="name" />
        </label>
        <label>
          <span class="etiqueta">Rol</span>
          <select name="rol" [(ngModel)]="rol">
            @for (r of roles; track r) {
              <option [value]="r">{{ menus[r].nombre }}</option>
            }
          </select>
        </label>
        @if (rol() === 'inversionista') {
          <label class="casilla"><input type="checkbox" name="premium" [(ngModel)]="premium" /> Premium</label>
        }
        <button class="boton boton--primario" type="submit">Ingresar</button>
      </form>
      <p class="texto-suave">¿No tienes cuenta? <a routerLink="/registro">Crear cuenta</a></p>
    </section>
  `,
  styles: `
    section { max-width: 420px; margin: 40px auto; display: grid; gap: 16px; padding: 28px; }
    form { display: grid; gap: 14px; }
    label { display: grid; gap: 4px; }
    .casilla { display: flex; align-items: center; gap: 8px; }
    input:not([type='checkbox']), select { min-height: 38px; padding: 0 10px; border: 1px solid var(--borde);
      border-radius: 6px; font: inherit; background: var(--superficie); }
  `,
})
export class Login {
  /** Ruta a la que se intentaba llegar antes de pedir sesión (guardas, UI-SIS-03). */
  readonly destino = input<string>();

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);

  protected readonly menus = MENUS;
  protected readonly roles = Object.keys(MENUS) as Rol[];
  protected readonly nombre = signal('Laura Gómez');
  protected readonly rol = signal<Rol>('inversionista');
  protected readonly premium = signal(false);

  protected entrar(): void {
    const rol = this.rol();
    this.sesion.iniciar({ nombre: this.nombre().trim() || 'Usuario', rol, premium: rol === 'inversionista' && this.premium() });
    const destino = this.destino();
    // Solo destinos internos de la propia división; nunca una URL externa.
    const valido = destino?.startsWith(RUTA_INICIAL[rol].split('/').slice(0, 2).join('/') + '/');
    this.router.navigateByUrl(valido ? destino! : RUTA_INICIAL[rol]);
  }
}
