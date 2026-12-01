let nextErrorId = 0;

export function engineError(code, message, cause) {
  return Object.assign(new Error(message, { cause }), {
    id: `engine-${++nextErrorId}`, code, recoverable: false
  });
}
