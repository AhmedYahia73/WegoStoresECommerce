import { Response, Request, NextFunction, ErrorRequestHandler } from "express";
import { AppError } from "../Errors";
import { StatusCodes } from "http-status-codes";
import Jwt from "jsonwebtoken";
import { IErrorResponse } from "../utils/response";

/** Two requests can pass the "already exists" checks together. The unique key refuses the second. */
function duplicateMessage(err: any): string {
  const key = /for key '([^']*)'\s*$/.exec(err.sqlMessage ?? err.cause?.sqlMessage ?? "")?.[1] ?? "";
  if (key.includes("subdomain")) return "Subdomain already exists";
  if (key.includes("email")) return "Email already exists";
  if (key.includes("phone")) return "Phone already exists";
  return "This record already exists";
}

export const errorHandler: ErrorRequestHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  let statusCode: number = StatusCodes.INTERNAL_SERVER_ERROR;
  let message: string = err.message || "Internal Server Error";
  let details: any | undefined = err.message;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    details = err.details;
  } else if (err.name === "ZodError") {
    statusCode = 400;
    message = "Validation failed";
    details = err.errors.map((error: any) => ({
      field: error.path.join("."),
      message: error.message,
    }));
  } else if (err instanceof Jwt.JsonWebTokenError) {
    statusCode = 401;
    message = "Invalid token";
  } else if (err instanceof Jwt.TokenExpiredError) {
    statusCode = 401;
    message = "Token expired";
  } else if (err.type === "entity.too.large") {
    statusCode = 413;
    message = "The uploaded image is too large. Please upload a smaller image.";
    details = "Max request size exceeded. Limit is 10MB.";
  } else if (err.code === "ER_ROW_IS_REFERENCED_2" || err.errno === 1451) {
    statusCode = StatusCodes.CONFLICT;
    message = "Cannot delete record because it has related child records. Pass delete_children=true to delete them.";
    details = err.sqlMessage || err.message;
  } else if ((err.code ?? err.cause?.code) === "ER_DUP_ENTRY") {
    statusCode = StatusCodes.CONFLICT;
    message = duplicateMessage(err);
    details = undefined;
  }

  const response: IErrorResponse = {
    success: false,
    error: {
      code: statusCode,
      message: message,
      details: details,
    },
  };

  if (statusCode >= 500) {
    console.error(`[${new Date().toISOString()}] ${err.stack || err}`);
    console.log(response);
  }
  res.status(statusCode).json(response);
};
