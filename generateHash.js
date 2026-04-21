const bcrypt = require('bcryptjs');

async function generateHash() {
    try {
        const password = 'admin123';
        const saltRounds = 10;
        const hash = await bcrypt.hash(password, saltRounds);
        console.log('='.repeat(60));
        console.log('Password: admin123');
        console.log('Hash yang dihasilkan:');
        console.log(hash);
        console.log('='.repeat(60));
        console.log('\nGunakan query SQL ini:');
        console.log(`UPDATE users SET password = '${hash}' WHERE user_name = 'admin';`);
        console.log('='.repeat(60));
    } catch (error) {
        console.error('Error:', error);
    }
}

generateHash();