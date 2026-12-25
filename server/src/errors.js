/** An error we expect and can explain to the person using the API. */
export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const notFound = (what) => new ApiError(404, 'not-found', `This ${what} does not exist.`);

export const changedElsewhere = (yours, latest) =>
  new ApiError(
    409,
    'changed-elsewhere',
    `This system was changed since you opened it. You have revision ${yours}, and the latest is ${latest}.`,
  );
