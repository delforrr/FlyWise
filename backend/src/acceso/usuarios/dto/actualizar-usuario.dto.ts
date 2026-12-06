import { PartialType, ApiSchema } from '@nestjs/swagger';
import { CrearUsuarioDto } from './crear-usuario.dto.js';

@ApiSchema({
  name: 'ActualizarUsuario',
  description: 'Campos opcionales del usuario.',
})
export class ActualizarUsuarioDto extends PartialType(CrearUsuarioDto) {}
