/**
 * CSV serialization helper utility adhering to RFC 4180.
 * Includes formula injection defense (CWE-1236) and strict character escaping.
 */
const { isTime, toIso } = require("./dbTime");

/**
 * Characters that could trigger formula execution in spreadsheet applications.
 */
const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Characters that require enclosing a CSV cell in double quotes.
 */
const SPECIAL_CHARS_REGEX = /[,"\r\n]/;

/**
 * Sanitizes and escapes a single CSV cell value according to RFC 4180.
 *
 * @param {*} value - Cell value to format.
 * @returns {string} - Escaped cell string.
 */
const escapeCsvCell = (value) => {
    if (value === null || value === undefined) {
        return "";
    }

    let str;
    if (isTime(value)) {
        str = toIso(value); // Temporal.Instant from the ORM, or a Date
    } else if (typeof value === "object") {
        str = JSON.stringify(value);
    } else {
        str = String(value);
    }

    // Formula Injection Defense (CWE-1236)
    // If the value begins with =, +, -, @, \t, or \r, prefix with a single quote
    // so spreadsheet software treats it as plain text instead of an executable macro.
    if (FORMULA_PREFIX_REGEX.test(str)) {
        str = `'${str}`;
    }

    // If the string contains comma, double quote, or newlines, enclose in quotes
    // and escape any internal double quotes by doubling them (" -> "")
    if (SPECIAL_CHARS_REGEX.test(str) || str.startsWith("'")) {
        return `"${str.replace(/"/g, '""')}"`;
    }

    return str;
};

/**
 * Converts headers and row data objects/arrays into an RFC 4180 compliant CSV string.
 *
 * @param {Array<{ key: string, label: string }>} columns - Ordered column definitions.
 * @param {Array<Object>} rows - Array of user record objects.
 * @returns {string} - Formatted CSV document string.
 */
const generateCsv = (columns, rows) => {
    if (!Array.isArray(columns) || columns.length === 0) {
        return "";
    }

    // Header line
    const headerLine = columns
        .map((col) => escapeCsvCell(col.label))
        .join(",");

    // Data lines
    const dataLines = (rows || []).map((row) =>
        columns
            .map((col) => escapeCsvCell(row[col.key]))
            .join(",")
    );

    return [headerLine, ...dataLines].join("\r\n");
};

module.exports = {
    escapeCsvCell,
    generateCsv
};
