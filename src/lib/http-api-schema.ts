import { type SchemaAST } from "effect";

export const AnnotationStatus: unique symbol = Symbol.for(
  "@capstone/AnnotationStatus",
);

const mergeStatus = (ast: SchemaAST.AST) =>
  ast._tag === "Transformation"
    ? {
        ...ast.to.annotations,
        ...ast.annotations,
      }
    : ast.annotations;

export const getStatus = (
  ast: SchemaAST.AST,
  defaultStatus: number,
) => {
  const merged = mergeStatus(ast);
  return (
    (merged[AnnotationStatus] as number | undefined) ??
    defaultStatus
  );
};
