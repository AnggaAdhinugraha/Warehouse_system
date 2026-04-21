// helpers/reportPDF.js

const PDFDocument = require('pdfkit-table');

class PDFGenerator {
    /**
     * Generate PDF from data
     * @param {Array} data - Array of objects
     * @param {Array} headers - Table headers
     * @param {string} title - Report title
     * @param {Object} options - Additional options
     * @returns {Promise<Buffer>}
     */
    static async generatePDF(data, headers, title = 'Laporan', options = {}) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({
                    size:   options.pageSize || 'A4',
                    layout: options.layout   || 'landscape',
                    margin: 50,
                    bufferPages: true //wajib untuk footer halaman
                });

                const chunks = [];
                doc.on('data',  chunk => chunks.push(chunk));
                doc.on('end',   ()    => resolve(Buffer.concat(chunks)));
                doc.on('error', reject);

                // ---- Judul ----
                doc.fontSize(18)
                   .font('Helvetica-Bold')
                   .fillColor('#000000') //pastikan warna teks hitam
                   .text(title, { align: 'center' });

                doc.fontSize(9)
                   .font('Helvetica')
                   .fillColor('#555555')
                   .text(`Generated: ${new Date().toLocaleString('id-ID')}`, { align: 'right' });

                doc.moveDown(1.5);

                // ---- Data tabel ----
                const tableData = {
                    title: '',
                    headers: headers,
                    rows: data.map(item =>
                        headers.map(header => {
                            const value = item[header.property];
                            return value !== null && value !== undefined ? String(value) : '';
                        })
                    )
                };

                // ---- Opsi tabel ----
                const tableOptions = {
                    prepareHeader: () => {
                        doc.font('Helvetica-Bold')
                           .fontSize(9)
                           .fillColor('#000000'); //header teks hitam
                    },
                    prepareRow: (row, indexColumn, indexRow) => {
                        //selalu set warna teks hitam setelah setiap baris
                        doc.font('Helvetica')
                           .fontSize(9)
                           .fillColor('#000000');
                    },
                    headerAlign: 'left',
                    align:       'left',
                    columnSpacing: 5,
                    padding:       5,
                };

                // ---- Render tabel ----
                doc.table(tableData, tableOptions);

                // ---- Nomor halaman di footer ----
                const range = doc.bufferedPageRange();
                for (let i = 0; i < range.count; i++) {
                    doc.switchToPage(i);
                    doc.fontSize(8)
                       .font('Helvetica')
                       .fillColor('#888888')
                       .text(
                           `Halaman ${i + 1} dari ${range.count}`,
                           50,
                           doc.page.height - 40,
                           { align: 'center', width: doc.page.width - 100 }
                       );
                }

                doc.end();

            } catch (error) {
                reject(error);
            }
        });
    }

    /**
     * Generate PDF dengan konten kustom
     */
    static async generateCustomPDF(contentBuilder, options = {}) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({
                    size:        options.pageSize || 'A4',
                    layout:      options.layout   || 'portrait',
                    margin:      50,
                    bufferPages: true
                });

                const chunks = [];
                doc.on('data',  chunk => chunks.push(chunk));
                doc.on('end',   ()    => resolve(Buffer.concat(chunks)));
                doc.on('error', reject);

                contentBuilder(doc);
                doc.end();

            } catch (error) {
                reject(error);
            }
        });
    }
}

module.exports = PDFGenerator;