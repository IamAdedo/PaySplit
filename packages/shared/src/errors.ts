/**
 * Error raised when a monetary or basis-point value violates the domain rules
 * (non-integer, unsafe, out of range, or lossy conversion).
 */
export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}
