import type { IncomingMessage, ServerResponse } from "node:http";

export function filmArtworkMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void): void;
