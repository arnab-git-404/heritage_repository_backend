// Expected service failures carry the existing API error details to controllers.
export default class ServiceError extends Error {
  constructor(statusCode, payload) {
    super(payload.errors?.[0]?.msg || "Operation failed");
    this.name = "ServiceError";
    this.statusCode = statusCode;
    this.payload = payload;
  }
}
