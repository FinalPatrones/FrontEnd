import { Component, computed, inject, input, isDevMode, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { OpcionesPipe, Selector } from '../../compartido/formulario';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { Autenticacion, duracionEspera, errorDeAutenticacion } from '../../core/autenticacion';
import { MENUS } from '../../core/menus';
import { Rol } from '../../core/modelos';
import { Sesion, rutaTrasIniciar } from '../../core/sesion';

/** `?aviso=` conocidos (i18n: login.avisos.<aviso>). */
const AVISOS = ['salida', 'contrasena', 'restablecida'];

/**
 * UI-PUB-05 · Inicio de sesión (paso 1 de 2): correo y contraseña contra
 * POST /api/auth/login. Si son correctos, ms01 envía el código y se pasa a
 * UI-PUB-06; si el administrador le apagó el código al usuario (usuario de prueba),
 * entra directo. El error es genérico: no revela si el correo existe.
 */
@Component({
  selector: 'aud-login',
  imports: [FormsModule, OpcionesPipe, RouterLink, Revelar, Selector, TranslocoPipe],
  template: `
    <div class="logo-centro">
      <img
        class="logo-img"
        src="assets/identidad/acciones-ud-logo-medianoche-esmeralda.png"
        alt="Acciones UD"
      />
    </div>
    <section class="tarjeta formulario" audRevelar>
      <h1>{{ 'login.titulo' | transloco }}</h1>
      @if (registrado()) {
        <div class="aviso aviso--exito" role="status">
          {{ 'login.verificada' | transloco }}
        </div>
      } @else if (textoAviso()) {
        <div class="aviso aviso--exito" role="status">{{ textoAviso()! | transloco }}</div>
      }
      @if (error()) {
        <div class="aviso aviso--error" role="alert">{{ error() }}</div>
      }
      <form (ngSubmit)="entrar()" #f="ngForm">
        <label>
          <span class="etiqueta">{{ 'login.correo' | transloco }}</span>
          <input name="correo" type="email" [(ngModel)]="correo" required autocomplete="username" />
        </label>
        <label>
          <span class="etiqueta">{{ 'login.contrasena' | transloco }}</span>
          <input
            name="contrasena"
            type="password"
            [(ngModel)]="contrasena"
            required
            autocomplete="current-password"
          />
        </label>
        <button class="boton boton--primario" type="submit" [disabled]="enviando() || f.invalid">
          {{ (enviando() ? 'login.verificando' : 'login.continuar') | transloco }}
        </button>
      </form>
      <p class="texto-suave">
        <a routerLink="/recuperar" [queryParams]="{ correo: correo() || null }">{{
          'login.olvidaste' | transloco
        }}</a>
      </p>
      <p class="texto-suave">
        {{ 'login.sinCuenta' | transloco }}
        <a routerLink="/registro">{{ 'comun.crearCuenta' | transloco }}</a>
      </p>

      @if (demo) {
        <details>
          <summary class="texto-suave">{{ 'login.demo' | transloco }}</summary>
          <form class="demo" (ngSubmit)="entrarDemo()">
            <aud-selector
              name="rol"
              class="selector-rol"
              [opciones]="roles | opciones: 'roles.'"
              [valor]="rolDemo()"
              (valorChange)="rolDemo.set($event ?? rolDemo())"
              [etiquetaAccesible]="'login.rolDemo' | transloco"
            />
            <button class="boton" type="submit">{{ 'login.entrarDemo' | transloco }}</button>
          </form>
          <div class="demo-sistema">
            <p class="texto-suave">{{ 'login.paginasSistema' | transloco }}</p>
            <div class="demo-links">
              <a class="boton boton--texto" routerLink="/404">404</a>
              <a class="boton boton--texto" routerLink="/403">403</a>
              <a class="boton boton--texto" routerLink="/sesion-expirada">{{
                'login.sesionExpirada' | transloco
              }}</a>
              <a class="boton boton--texto" routerLink="/error">{{ 'login.error' | transloco }}</a>
              <a class="boton boton--texto" routerLink="/cuenta-restringida">{{
                'login.cuentaRestringida' | transloco
              }}</a>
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
  private readonly transloco = inject(TranslocoService);

  protected readonly correo = signal('');
  protected readonly contrasena = signal('');
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly textoAviso = computed(() => {
    const aviso = this.aviso() ?? '';
    return AVISOS.includes(aviso) ? `login.avisos.${aviso}` : null;
  });

  /** Entrar con cualquier rol sin backend: solo con `ng serve`, nunca en el build de producción. */
  protected readonly demo = isDevMode();
  protected readonly roles = Object.keys(MENUS) as Rol[];
  protected readonly rolDemo = signal<Rol>('inversionista');

  protected entrar(): void {
    this.enviando.set(true);
    this.error.set(null);
    this.autenticacion.iniciarSesion(this.correo(), this.contrasena()).subscribe({
      next: (resultado) => {
        // La contraseña no se conserva más allá del paso 1.
        this.contrasena.set('');
        if (resultado.tipo === 'sesion') {
          // Usuario de prueba sin verificación en dos pasos: ya hay sesión, no se pide código.
          const ruta = rutaTrasIniciar(
            resultado.usuario.rol,
            this.destino(),
            resultado.usuario.roles,
          );
          this.router.navigateByUrl(ruta);
          return;
        }
        this.enviando.set(false);
        this.router.navigate(['/login/mfa'], { queryParams: { destino: this.destino() } });
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        const problema = errorDeAutenticacion(e);
        if (problema.estado === 403 && /inactiva/i.test(problema.mensaje)) {
          // INACTIVO (HU-07 CA3): la contraseña era correcta, pero no puede entrar.
          this.error.set(this.transloco.translate('login.inactiva'));
          return;
        }
        if (problema.estado === 429) {
          this.error.set(
            problema.reintentarEn
              ? this.transloco.translate('login.demasiados', {
                  espera: duracionEspera(problema.reintentarEn),
                })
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
    this.sesion.iniciar({
      nombre: this.transloco.translate('login.usuarioDemo'),
      rol,
      premium: false,
    });
    this.router.navigateByUrl(rutaTrasIniciar(rol, this.destino()));
  }
}
