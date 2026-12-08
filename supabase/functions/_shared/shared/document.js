/**
 * @typedef {import('../generated/frontend/database.ts').Document} Document
 */

export function validateDocumentInput(input) {
    if (!input || typeof input !== 'object') {
        throw new Error('Invalid document input');
    }

    if (
        typeof input.title !== 'string' ||
        input.title.trim().length === 0 ||
        input.title.trim().length > 200
    ) {
        throw new Error('Title must contain 1–200 characters');
    }

    if (
        typeof input.content !== 'string' ||
        input.content.length > 100000
    ) {
        throw new Error('Invalid document content');
    }

    return {
        title: input.title.trim(),
        content: input.content
    };
}

export function validateDocumentId(id) {
    const pattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (typeof id !== 'string' || !pattern.test(id)) {
        throw new Error('Invalid document ID');
    }

    return id;
}

/** @returns {Document} */
export function deserializeDocument(data) {
    if (!data || typeof data !== 'object') {
        throw new Error('Invalid document response');
    }

    validateDocumentId(data.id);
    validateDocumentId(data.owner_id);
    const input = validateDocumentInput(data);

    if (
        typeof data.created_at !== 'string' ||
        typeof data.updated_at !== 'string'
    ) {
        throw new Error('Invalid document timestamps');
    }

    return {
        id: data.id,
        owner_id: data.owner_id,
        title: input.title,
        content: input.content,
        created_at: data.created_at,
        updated_at: data.updated_at
    };
}