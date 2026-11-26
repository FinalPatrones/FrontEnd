import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MisDatosBroker, UsuarioMe } from '../../core/cuenta';
import { ES } from '../../i18n/es';
import { DatosBroker, validar } from './datos-broker';

const URL = '/api/usuarios/me/datos-broker';

function datos(cambios: Partial<MisDatosBroker> = {}): MisDatosBroker {
  return {
    nombre: 'Daniel',
    apellido: 'Molina',
    identificacion: {
      tipoDocumento: 'CC',
      numeroDocumento: '*******756',
      fechaNacimiento: '1999-05-01',
      paisCiudadania: 'COL',
      paisNacimiento: 'COL',
      paisResidenciaFiscal: 'COL',
    },
    direccion: {
      linea: 'Calle 1 # 2-3',
      ciudad: 'Bogotá',
      departamento: 'Bogotá D.C.',
      codigoPostal: '110111',
      pais: 'COL',
    },
    cuentaBrokerEstado: 'REJECTED',
    rechazo: {
      motivo: 'state must contain only alphanumeric and space ASCII characters',
      campos: ['direccion.departamento'],
      interno: false,
    },
    corregible: true,
    ...cambios,
  };
}

describe('Datos del bróker (HU-08 CA3)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend?.verify());

  function responderUsuario(
    estado = 'REJECTED',
    sincronizacionBroker?: UsuarioMe['sincronizacionBroker'],
  ): void {
    backend.expectOne('/api/usuarios/me').flush({
      perfil: { cuentaBrokerEstado: estado },
      sincronizacionBroker,
    });
  }

  it('muestra el rechazo y marca el campo objetado', async () => {
    const fixture = TestBed.createComponent(DatosBroker);
    fixture.detectChanges();
    responderUsuario();
    backend.expectOne(URL).flush(datos());
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('no aprobó su cuenta');
    expect(el.textContent).toContain('Departamento');
    expect(el.querySelectorAll('label.objetado')).toHaveLength(1);
    expect((el.querySelector('input[name=numeroDocumento]') as HTMLInputElement).placeholder).toBe(
      '*******756',
    );
  });

  it('no deja guardar con puntos en el departamento y luego envía la corrección', async () => {
    const fixture = TestBed.createComponent(DatosBroker);
    fixture.detectChanges();
    responderUsuario();
    backend.expectOne(URL).flush(datos());
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const boton = el.querySelector('button[type=submit]') as HTMLButtonElement;

    boton.click();
    fixture.detectChanges();
    backend.expectNone(URL, 'PUT bloqueado por la validación local');
    expect(el.textContent).toContain('sin puntos ni símbolos');

    const depto = el.querySelector('input[name=departamento]') as HTMLInputElement;
    depto.value = 'Bogota DC';
    depto.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    boton.click();
    const put = backend.expectOne((r) => r.method === 'PUT' && r.url === URL);
    expect(put.request.body.direccion.departamento).toBe('Bogota DC');
    expect(put.request.body.identificacion.numeroDocumento).toBe('');
    put.flush(datos({ cuentaBrokerEstado: 'CORRECCION_ENVIADA', rechazo: undefined }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('la cuenta se solicitó nuevamente');
  });

  it('muestra los errores del servidor por campo', async () => {
    const fixture = TestBed.createComponent(DatosBroker);
    fixture.detectChanges();
    responderUsuario();
    backend.expectOne(URL).flush(datos({ direccion: { ...datos().direccion, departamento: 'X' } }));
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('button[type=submit]') as HTMLButtonElement).click();
    backend
      .expectOne((r) => r.method === 'PUT')
      .flush(
        {
          detail: 'Datos inválidos',
          errores: { 'identificacion.fechaNacimiento': 'debe ser mayor' },
        },
        { status: 400, statusText: 'x' },
      );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('debe ser mayor');
  });

  it('conserva el aviso interno y permite editar la identificación de una cuenta abierta', async () => {
    const fixture = TestBed.createComponent(DatosBroker);
    fixture.detectChanges();
    responderUsuario('ACTIVE');
    backend.expectOne(URL).flush(
      datos({
        corregible: false,
        rechazo: { campos: [], interno: true },
        cuentaBrokerEstado: 'ACTIVE',
      }),
    );
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('nuestro equipo lo está revisando');
    expect(el.textContent).toContain('Guardar cambios de identificación');
    expect((el.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(false);
  });

  it('avisa si no carga', async () => {
    const fixture = TestBed.createComponent(DatosBroker);
    fixture.detectChanges();
    responderUsuario();
    backend.expectOne(URL).flush(null, { status: 409, statusText: 'x' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.aviso--error')).not.toBeNull();
  });

  it('con una sola carga del usuario muestra PENDIENTE y bloquea nuevas ediciones', async () => {
    const fixture = TestBed.createComponent(DatosBroker);
    fixture.detectChanges();
    responderUsuario('ACTIVE', { versionDatos: 2, estado: 'PENDIENTE' });
    backend.expectOne(URL).flush(datos({ corregible: false, cuentaBrokerEstado: 'ACTIVE' }));
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain(ES.sincronizacion.PENDIENTE);
    expect((el.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
    expect((el.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(true);
    backend.expectNone('/api/usuarios/me');
    fixture.destroy();
  });

  it('tras rechazo envía solo el campo modificado por PATCH y sigue pendiente', async () => {
    const fixture = TestBed.createComponent(DatosBroker);
    fixture.detectChanges();
    responderUsuario('ACTIVE', {
      versionDatos: 2,
      estado: 'RECHAZADO',
      motivo: 'Revisa la dirección.',
    });
    backend.expectOne(URL).flush(
      datos({
        corregible: false,
        cuentaBrokerEstado: 'ACTIVE',
        rechazo: undefined,
        direccion: { ...datos().direccion, departamento: 'Cundinamarca' },
      }),
    );
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Revisa la dirección.');
    const ciudad = el.querySelector('input[name=ciudad]') as HTMLInputElement;
    ciudad.value = 'Cali';
    ciudad.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el.querySelector('button[type=submit]') as HTMLButtonElement).click();
    const peticion = backend.expectOne((r) => r.method === 'PATCH' && r.url === '/api/usuarios/me');
    expect(peticion.request.body).toEqual({ direccion: { ciudad: 'Cali' } });
    peticion.flush({
      perfil: { cuentaBrokerEstado: 'ACTIVE' },
      sincronizacionBroker: { versionDatos: 3, estado: 'PENDIENTE' },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect((el.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(true);
    expect(ciudad.value).toBe('Cali');
    backend.expectNone(URL);
    backend.expectNone('/api/usuarios/me');
    fixture.destroy();
  });

  it('un fallo de red del PATCH conserva lo escrito y permite reintentar', async () => {
    const fixture = TestBed.createComponent(DatosBroker);
    fixture.detectChanges();
    responderUsuario('ACTIVE');
    backend.expectOne(URL).flush(
      datos({
        corregible: false,
        cuentaBrokerEstado: 'ACTIVE',
        direccion: { ...datos().direccion, departamento: 'Cundinamarca' },
      }),
    );
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const ciudad = el.querySelector('input[name=ciudad]') as HTMLInputElement;
    ciudad.value = 'Cali';
    ciudad.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el.querySelector('button[type=submit]') as HTMLButtonElement).click();
    backend.expectOne((r) => r.method === 'PATCH').error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(ciudad.value).toBe('Cali');
    expect(el.querySelector('.aviso--error')).not.toBeNull();
    expect((el.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('valida como ms01 y el custodio', () => {
    const base = datos();
    const ok = {
      ...base,
      identificacion: { ...base.identificacion, numeroDocumento: '' },
      direccion: { ...base.direccion, departamento: 'Cundinamarca' },
    };
    expect(validar(ok)).toEqual({});
    expect(
      validar({
        ...ok,
        nombre: ' ',
        identificacion: { ...ok.identificacion, numeroDocumento: '1.2', fechaNacimiento: '' },
        direccion: { ...ok.direccion, linea: '', codigoPostal: '1' },
      }),
    ).toEqual({
      nombre: 'datosBroker.err.requerido',
      'direccion.linea': 'datosBroker.err.requerido',
      'direccion.codigoPostal': 'registro.err.codigoPostal',
      'identificacion.numeroDocumento': 'datosBroker.err.documento',
      'identificacion.fechaNacimiento': 'datosBroker.err.requerido',
    });
  });
});
