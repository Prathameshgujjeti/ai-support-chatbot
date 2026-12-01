/**
 * Request validation helper.
 *
 * Parses `req.body`, `req.query` or `req.params` with a Zod schema and returns
 * fully typed data. Invalid input throws a `ZodError`, which the error handler
 * turns into a 400 response with the list of problems.
 *
 * @example
 *   const body = parse(req.body, z.object({ email: z.string().email() }));
 */
import type { z } from "zod";

export function parse<T extends z.ZodType>(input: unknown, schema: T): z.infer<T> {
  return schema.parse(input);
}
