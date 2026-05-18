// helpers/excelExport.js

const ExcelJS = require('exceljs');

class ExcelExporter {
    /**
     * Generate Excel file from data
     */
    static async generateExcel(data, columns, sheetName = 'Report', title = 'Laporan') {
        const workbook  = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet(sheetName);

        worksheet.properties.defaultRowHeight = 20;

        // Set columns dulu sebelum merge/add rows
        worksheet.columns = columns.map(col => ({
            key:   col.key,
            width: col.width || 15,
        }));

        // ---- Baris 1: Judul ----
        const lastCol = String.fromCharCode(64 + columns.length);
        worksheet.mergeCells(`A1:${lastCol}1`);
        const titleCell  = worksheet.getCell('A1');
        titleCell.value  = title;
        titleCell.font   = { size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
        titleCell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4472C4' } };
        titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
        worksheet.getRow(1).height = 35;


        // ---- Baris 2: Timestamp ----
        worksheet.mergeCells(`A2:${lastCol}2`);
        const dateCell   = worksheet.getCell('A2');
        dateCell.value   = `Generated: ${new Date().toLocaleString('id-ID')}`;
        dateCell.font    = { size: 9, italic: true, color: { argb: 'FF555555' } };
        dateCell.alignment = { vertical: 'middle', horizontal: 'right' };
        worksheet.getRow(2).height = 18;


        // ---- Baris 3: Kosong ----
        worksheet.addRow([]);


        // ---- Baris 4: Header kolom ----
        const headerValues = columns.map(col => col.header);
        const headerRow    = worksheet.addRow(headerValues);
        headerRow.height   = 25;
        headerRow.eachCell(cell => {
            cell.font      = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
            cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF366092' } };
            cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
            cell.border    = {
                top:    { style: 'thin', color: { argb: 'FFFFFFFF' } },
                left:   { style: 'thin', color: { argb: 'FFFFFFFF' } },
                bottom: { style: 'thin', color: { argb: 'FFFFFFFF' } },
                right:  { style: 'thin', color: { argb: 'FFFFFFFF' } },
            };
        });


        // ---- Baris 5+: Data ----
        data.forEach((item, index) => {
            const rowValues = columns.map(col => item[col.key] ?? '');
            const row       = worksheet.addRow(rowValues);
            row.height      = 20;

            const bgColor = index % 2 === 0 ? 'FFF2F7FF' : 'FFFFFFFF';
            row.eachCell(cell => {
                cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                cell.font      = { size: 10, color: { argb: 'FF000000' } };
                cell.alignment = { vertical: 'middle', wrapText: false };
                cell.border    = {
                    top:    { style: 'thin', color: { argb: 'FFDDDDDD' } },
                    left:   { style: 'thin', color: { argb: 'FFDDDDDD' } },
                    bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } },
                    right:  { style: 'thin', color: { argb: 'FFDDDDDD' } },
                };
            });
        });


        // ---- Auto-fit lebar kolom ----
        worksheet.columns.forEach((column, i) => {
            const headerLen = (columns[i]?.header || '').length;
            let   maxLen    = headerLen;

            data.forEach(item => {
                const val    = item[columns[i]?.key];
                const valLen = val !== null && val !== undefined ? String(val).length : 0;
                if (valLen > maxLen) maxLen = valLen;
            });

            column.width = Math.max(maxLen + 4, columns[i]?.width || 12);
        });

        const buffer = await workbook.xlsx.writeBuffer();
        return buffer;
    }

    /**
     * Generate Excel dengan multiple sheet
     */
    static async generateMultiSheetExcel(sheets) {
        const workbook = new ExcelJS.Workbook();

        for (const sheet of sheets) {
            const worksheet = workbook.addWorksheet(sheet.name);
            worksheet.properties.defaultRowHeight = 20;

            // set columns dulu
            worksheet.columns = sheet.columns.map(col => ({
                key:   col.key,
                width: col.width || 15,
            }));

            const lastCol = String.fromCharCode(64 + sheet.columns.length);


            // Judul
            worksheet.mergeCells(`A1:${lastCol}1`);
            const titleCell  = worksheet.getCell('A1');
            titleCell.value  = sheet.title;
            titleCell.font   = { size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
            titleCell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4472C4' } };
            titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
            worksheet.getRow(1).height = 35;


            // Timestamp
            worksheet.mergeCells(`A2:${lastCol}2`);
            const dateCell   = worksheet.getCell('A2');
            dateCell.value   = `Generated: ${new Date().toLocaleString('id-ID')}`;
            dateCell.font    = { size: 9, italic: true, color: { argb: 'FF555555' } };
            dateCell.alignment = { vertical: 'middle', horizontal: 'right' };
            worksheet.getRow(2).height = 18;


            // Baris kosong
            worksheet.addRow([]);


            // Header
            const headerValues = sheet.columns.map(col => col.header);
            const headerRow    = worksheet.addRow(headerValues);
            headerRow.height   = 25;
            headerRow.eachCell(cell => {
                cell.font      = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
                cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF366092' } };
                cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                cell.border    = {
                    top:    { style: 'thin', color: { argb: 'FFFFFFFF' } },
                    left:   { style: 'thin', color: { argb: 'FFFFFFFF' } },
                    bottom: { style: 'thin', color: { argb: 'FFFFFFFF' } },
                    right:  { style: 'thin', color: { argb: 'FFFFFFFF' } },
                };
            });


            // Data
            sheet.data.forEach((item, index) => {
                const rowValues = sheet.columns.map(col => item[col.key] ?? '');
                const row       = worksheet.addRow(rowValues);
                row.height      = 20;

                const bgColor = index % 2 === 0 ? 'FFF2F7FF' : 'FFFFFFFF';
                row.eachCell(cell => {
                    cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                    cell.font      = { size: 10, color: { argb: 'FF000000' } };
                    cell.alignment = { vertical: 'middle' };
                    cell.border    = {
                        top:    { style: 'thin', color: { argb: 'FFDDDDDD' } },
                        left:   { style: 'thin', color: { argb: 'FFDDDDDD' } },
                        bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } },
                        right:  { style: 'thin', color: { argb: 'FFDDDDDD' } },
                    };
                });
            });

            
            // Auto-fit
            worksheet.columns.forEach((column, i) => {
                const headerLen = (sheet.columns[i]?.header || '').length;
                let   maxLen    = headerLen;
                sheet.data.forEach(item => {
                    const val    = item[sheet.columns[i]?.key];
                    const valLen = val !== null && val !== undefined ? String(val).length : 0;
                    if (valLen > maxLen) maxLen = valLen;
                });
                column.width = Math.max(maxLen + 4, sheet.columns[i]?.width || 12);
            });
        }

        const buffer = await workbook.xlsx.writeBuffer();
        return buffer;
    }
}

module.exports = ExcelExporter;