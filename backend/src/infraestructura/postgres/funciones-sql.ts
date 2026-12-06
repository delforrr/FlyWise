// Único punto que usa los módulos internos de Prisma para llamar funciones de PostgreSQL
// que su constructor tipado no expone.
import { FunctionCallExpr } from '@prisma/orm-postgres/relational-core/ast';
import { ExpressionImpl } from '@prisma/orm-postgres/relational-core/expression';

type Argumentos = Parameters<typeof FunctionCallExpr.of>[1];

/** Expresión `nombre(argumentos)` con el tipo de retorno indicado. */
export function funcionSql<
  T extends ConstructorParameters<typeof ExpressionImpl>[1],
>(nombre: string, argumentos: Argumentos, tipo: T) {
  return new ExpressionImpl(FunctionCallExpr.of(nombre, argumentos), tipo);
}

/** Llamada anidada, para usarla como argumento de otra función. */
export function llamadaSql(nombre: string, argumentos: Argumentos) {
  return FunctionCallExpr.of(nombre, argumentos);
}
