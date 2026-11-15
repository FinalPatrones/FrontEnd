import { HttpErrorResponse } from '@angular/common/http';
import { errorAsesoria } from './asesoria';

describe('errorAsesoria', () => {
  it('lee el cuerpo de error de ms12', () => {
    const e = new HttpErrorResponse({
      status: 409,
      error: { error: 'PLAN_RESPONDIDO', mensaje: 'Ya respondido', errores: { a: 'b' } },
    });
    expect(errorAsesoria(e)).toEqual({
      codigo: 'PLAN_RESPONDIDO',
      mensaje: 'Ya respondido',
      errores: { a: 'b' },
    });
  });

  it('usa el estado y el mensaje HTTP si el cuerpo no trae campos', () => {
    const e = new HttpErrorResponse({ status: 500, error: {}, url: '/api/x' });
    const r = errorAsesoria(e);
    expect(r.codigo).toBe('500');
    expect(r.mensaje).toContain('/api/x');
    expect(r.errores).toEqual({});
  });

  it('cualquier otra cosa es desconocida', () => {
    expect(errorAsesoria(new Error('x'))).toEqual({
      codigo: 'DESCONOCIDO',
      mensaje: '',
      errores: {},
    });
  });
});
