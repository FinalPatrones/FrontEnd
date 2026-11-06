import { DatosRegistro } from '../core/autenticacion';

/** Cuerpo válido de POST /api/auth/registro con datos ficticios. */
export function registroDePrueba(): DatosRegistro {
  return {
    nombre: 'Ana',
    apellido: 'Pérez',
    correo: 'ana@x.co',
    telefono: '+573001234567',
    contrasena: 'Secreta12345',
    identificacion: {
      tipoDocumento: 'CC',
      numeroDocumento: '1012345678',
      fechaNacimiento: '1998-04-12',
      paisCiudadania: 'COL',
      paisNacimiento: 'COL',
      paisResidenciaFiscal: 'COL',
    },
    direccion: {
      linea: 'Calle 40 # 8-50',
      ciudad: 'Bogotá',
      departamento: 'Cundinamarca',
      codigoPostal: '110231',
      pais: 'COL',
    },
    origenFondos: ['EMPLEO'],
    declaraciones: {
      personaControl: false,
      afiliadoBolsaFinra: false,
      politicamenteExpuesto: false,
      familiarExpuesto: false,
    },
    perfil: {
      nivelExperiencia: 'PRINCIPIANTE',
      interesesMercado: [],
      interesesSector: ['TECNOLOGIA'],
    },
    aceptaAcuerdoCliente: true,
    autorizaTratamientoDatos: true,
  };
}
