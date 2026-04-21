/**
 * Standarisasi format JSON response untuk semua API endpoint.
 */

// SUCCESS
const success = (res, data = null, message = 'Success', statusCode = 200) => {
    const payload = {
        success: true,
        message
    };

    if (data !== null) {
        payload.data = data;
    }

    return res.status(statusCode).json(payload);
};

// CREATED (201)
const created = (res, data = null, message = 'Resource created successfully') => {
    return success(res, data, message, 201);
};

// ERROR (GENERAL)
const error = (res, message = 'Internal Server Error', statusCode = 500, errors = null) => {
    const payload = {
        success: false,
        message
    };

    if (errors && Array.isArray(errors) && errors.length > 0) {
        payload.errors = errors;
    }

    return res.status(statusCode).json(payload);
};

// 400
const badRequest = (res, message = 'Bad Request', errors = null) => {
    return error(res, message, 400, errors);
};

// 401
const unauthorized = (res, message = 'Unauthorized') => {
    return error(res, message, 401);
};

// 403
const forbidden = (res, message = 'Forbidden: Access denied') => {
    return error(res, message, 403);
};

// 404
const notFound = (res, message = 'Resource not found') => {
    return error(res, message, 404);
};

// 409
const conflict = (res, message = 'Data already exists (duplicate entry)') => {
    return error(res, message, 409);
};

// PAGINATION
const paginated = (res, data = [], total = 0, page = 1, limit = 10, message = 'Success') => {
    const parsedPage  = parseInt(page)  || 1;
    const parsedLimit = parseInt(limit) || 10;

    const totalPages = parsedLimit > 0
        ? Math.ceil(total / parsedLimit)
        : 0;

    return res.status(200).json({
        success: true,
        message,
        data,
        pagination: {
            total,
            page: parsedPage,
            limit: parsedLimit,
            totalPages
        }
    });
};

module.exports = {
    success,
    created,
    error,
    conflict,
    badRequest,
    unauthorized,
    forbidden,
    notFound,
    paginated
};