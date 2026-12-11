/**
 * Express 4 does not forward rejected promises from async route handlers.
 * Patch the router layer so those rejections reach the error middleware
 * instead of becoming unhandledRejection events.
 */
type Next = (err?: unknown) => void;

type LayerProto = {
  handle_request: (req: unknown, res: unknown, next: Next) => void;
  handle: (...args: unknown[]) => unknown;
};

const Layer = require('express/lib/router/layer') as { prototype: LayerProto };

const original = Layer.prototype.handle_request;

Layer.prototype.handle_request = function patchedHandleRequest(
  this: LayerProto,
  req: unknown,
  res: unknown,
  next: Next
) {
  if (this.handle.length > 3) {
    return original.call(this, req, res, next);
  }
  try {
    const result = this.handle(req, res, next) as { catch?: (onReject: (err: unknown) => void) => void } | void;
    if (result && typeof result.catch === 'function') {
      result.catch((err) => next(err));
    }
  } catch (err) {
    next(err);
  }
};
