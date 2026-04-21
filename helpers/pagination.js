const getPagination = (query) => {
    const page  = Math.max(1, parseInt(query.page)  || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));
    const offset = (page - 1) * limit;
    return { page, limit, offset };
};

/**
 * buat bangun klausa WHERE dari filter object.
 * misla: { status: 'A', supplier_id: 1 } → "WHERE status = ? AND supplier_id = ?"
 *
 * @param {Object} filters  - key/value filter
 * @param {string} [search] - kata kunci pencarian
 * @param {string[]} [searchFields] - kolom yang dicari (LIKE)
 * @returns {{ clause: string, values: any[] }}
 */
const buildWhereClause = (filters = {}, search = '', searchFields = []) => {
    const conditions = [];
    const values     = [];

    // Filter eksak
    Object.entries(filters).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
            conditions.push(`${key} = ?`);
            values.push(val);
        }
    });

    // Pencarian LIKE
    if (search && searchFields.length > 0) {
        const likeClauses = searchFields.map(f => `${f} LIKE ?`);
        conditions.push(`(${likeClauses.join(' OR ')})`);
        searchFields.forEach(() => values.push(`%${search}%`));
    }

    const clause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    return { clause, values };
};

module.exports = { getPagination, buildWhereClause };