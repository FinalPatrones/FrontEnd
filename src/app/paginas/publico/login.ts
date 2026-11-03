import { Component, computed, inject, input, isDevMode, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Revelar } from '../../compartido/efectos';
import { Autenticacion, duracionEspera, errorDeAutenticacion } from '../../core/autenticacion';
import { MENUS } from '../../core/menus';
import { Rol } from '../../core/modelos';
import { Sesion, rutaTrasIniciar } from '../../core/sesion';

const AVISOS: Record<string, string> = {
  salida: 'Cerraste sesión.',
  contrasena: 'Cambiaste tu contraseña. Inicia sesión de nuevo en todos tus dispositivos.',
  restablecida: 'Tu contraseña quedó restablecida. Ya puedes iniciar sesión.',
};

/**
 * UI-PUB-05 · Inicio de sesión (paso 1 de 2): correo y contraseña contra
 * POST /api/auth/login. Si son correctos, ms01 envía el código y se pasa a
 * UI-PUB-06. El error es genérico: no revela si el correo existe.
 */
@Component({
  selector: 'aud-login',
  imports: [FormsModule, RouterLink, Revelar],
  template: `
    <div class="logo-centro">
      <img
        class="logo-img"
        src="assets/identidad/acciones-ud-logo-medianoche-esmeralda.png"
        alt="Acciones UD"
      />
    </div>
    <section class="tarjeta formulario" audRevelar>
      <h1>Iniciar sesión</h1>
      @if (registrado()) {
        <div class="aviso aviso--exito" role="status">
          Tu cuenta quedó verificada. Ahora inicia sesión.
        </div>
      } @else if (textoAviso()) {
        <div class="aviso aviso--exito" role="status">{{ textoAviso() }}</div>
      }
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error() }}</div>
      }
      <form (ngSubmit)="entrar()" #f="ngForm">
        <label>
          <span class="etiqueta">Correo</span>
          <input name="correo" type="email" [(ngModel)]="correo" required autocomplete="username" />
        </label>
        <label>
          <span class="etiqueta">Contraseña</span>
          <input
            name="contrasena"
            type="password"
            [(ngModel)]="contrasena"
            required
            autocomplete="current-password"
          />
        </label>
        <button class="boton boton--primario" type="submit" [disabled]="enviando() || f.invalid">
          {{ enviando() ? 'Verificando…' : 'Continuar' }}
        </button>
      </form>
      <p class="texto-suave">
        <a routerLink="/recuperar" [queryParams]="{ correo: correo() || null }"
          >¿Olvidaste tu contraseña?</a
        >
      </p>
      <p class="texto-suave">¿No tienes cuenta? <a routerLink="/registro">Crear cuenta</a></p>

      @if (demo) {
        <details>
          <summary class="texto-suave">Acceso de demostración (solo en desarrollo)</summary>
          <form class="demo" (ngSubmit)="entrarDemo()">
            <select name="rol" [(ngModel)]="rolDemo" aria-label="Rol de demostración">
              @for (r of roles; track r) {
                <option [value]="r">{{ menus[r].nombre }}</option>
              }
            </select>
            <button class="boton" type="submit">Entrar sin backend</button>
          </form>
          <div class="demo-sistema">
            <p class="texto-suave">Páginas de sistema</p>
            <div class="demo-links">
              <a class="boton boton--texto" routerLink="/404">404</a>
              <a class="boton boton--texto" routerLink="/403">403</a>
              <a class="boton boton--texto" routerLink="/sesion-expirada">Sesión expirada</a>
              <a class="boton boton--texto" routerLink="/error">Error</a>
              <a class="boton boton--texto" routerLink="/cuenta-restringida">Cuenta restringida</a>
            </div>
          </div>
        </details>
      }
    </section>
  `,
  styles: `
    .logo-centro {
      display: flex;
      justify-content: center;
      margin: 24px auto 0;
      max-width: 440px;
    }
    .logo-img {
      height: 56px;
      width: auto;
      display: block;
    }
    .demo {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
    .demo-sistema {
      margin-top: 12px;
    }
    .demo-links {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
  `,
})
export class Login {
  /** Ruta a la que se intentaba llegar antes de pedir sesión (guardas, UI-SIS-03). */
  readonly destino = input<string>();
  /** `?registrado=1` al venir de UI-PUB-03 con la cuenta ya verificada. */
  readonly registrado = input<string>();
  /** `?aviso=` al volver de cerrar sesión, cambiar o restablecer la contraseña. */
  readonly aviso = input<string>();

  private readonly autenticacion = inject(Autenticacion);
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);

  protected readonly correo = signal('');
  protected readonly contrasena = signal('');
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly textoAviso = computed(() => AVISOS[this.aviso() ?? ''] ?? null);

  /** Entrar con cualquier rol sin backend: solo con `ng serve`, nunca en el build de producción. */
  protected readonly demo = isDevMode();
  protected readonly menus = MENUS;
  protected readonly roles = Object.keys(MENUS) as Rol[];
  protected readonly rolDemo = signal<Rol>('inversionista');

  protected entrar(): void {
    this.enviando.set(true);
    this.error.set(null);
    this.autenticacion.iniciarSesion(this.correo(), this.contrasena()).subscribe({
      next: () => {
        // La contraseña no se conserva más allá del paso 1.
        this.contrasena.set('');
        this.enviando.set(false);
        this.router.navigate(['/login/mfa'], { queryParams: { destino: this.destino() } });
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        const problema = errorDeAutenticacion(e);
        if (problema.estado === 403 && /inactiva/i.test(problema.mensaje)) {
          // INACTIVO (HU-07 CA3): la contraseña era correcta, pero no puede entrar.
          this.error.set('Tu cuenta está inactiva. Comunícate con un administrador.');
          return;
        }
        if (problema.estado === 429) {
          this.error.set(
            problema.reintentarEn
              ? `Demasiados intentos fallidos. Podrás intentarlo de nuevo en ${duracionEspera(problema.reintentarEn)}.`
              : problema.mensaje,
          );
          return;
        }
        if (problema.estado === 403) {
          // Contraseña correcta, pero falta verificar el teléfono (UI-PUB-03).
          this.contrasena.set('');
          this.router.navigate(['/registro/verificar'], {
            queryParams: { correo: this.correo().trim().toLowerCase() },
          });
          return;
        }
        this.error.set(problema.mensaje);
      },
    });
  }

  protected entrarDemo(): void {
    const rol = this.rolDemo();
    this.sesion.iniciar({ nombre: 'Usuario de demostración', rol, premium: false });
    this.router.navigateByUrl(rutaTrasIniciar(rol, this.destino()));
  }
}
