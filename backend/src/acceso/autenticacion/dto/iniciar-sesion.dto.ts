import { IsBoolean, IsOptional } from 'class-validator';
import { PickType, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { CrearUsuarioDto } from '../../usuarios/dto/crear-usuario.dto.js';

@ApiSchema({
  name: 'IniciarSesion',
  description: 'Credenciales y preferencia de duración de sesión.',
})
export class IniciarSesionDto extends PickType(CrearUsuarioDto, [
  'correo',
  'password',
] as const) {
  @IsOptional()
  @IsBoolean()
  @ApiPropertyOptional({
    description: 'Mantiene la sesión hasta 7 días; sin marcar, hasta 24 horas',
    default: false,
  })
  remember?: boolean;
}
