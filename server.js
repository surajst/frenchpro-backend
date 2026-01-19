const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { createClient } = require('@supabase/supabase-js');
const nodemailer = require('nodemailer');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Supabase setup
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env file');
    console.error('Please see SUPABASE_SETUP.md for instructions');
    process.exit(1);
}

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Test Supabase connection
supabase.from('contacts').select('count').limit(1)
    .then(() => {
        console.log('Connected to Supabase database');
        console.log('Contacts table ready');
    })
    .catch((error) => {
        console.error('Error connecting to Supabase:', error.message);
        console.error('Please ensure the contacts table exists in your Supabase database');
        console.error('See SUPABASE_SETUP.md for table creation SQL');
    });

// Email configuration (using Gmail as example - update with your email)
const createTransporter = () => {
    // If email credentials are provided in .env, use them
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
        return nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
    }
    return null;
};

// API Routes

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: 'Server is running' });
});

// Submit contact form
app.post('/api/contact', async (req, res) => {
    const { parentName, kidName, schoolName, areaPincode, childClass, board, phone, message } = req.body;

    // Validation
    if (!parentName || !kidName || !schoolName || !areaPincode || !childClass || !board || !phone) {
        return res.status(400).json({ 
            success: false, 
            error: 'Missing required fields' 
        });
    }

    // Validate phone number format (Indian mobile numbers: 10 digits starting with 6-9)
    let cleanPhone = phone.replace(/\s+/g, '');
    
    // Remove +91 or 91 prefix if present (only if number is 12-13 digits, meaning it actually has a prefix)
    // For 10-digit numbers like 9148521010, don't treat 91 as a prefix
    if (cleanPhone.length >= 12 && (cleanPhone.startsWith('+91') || cleanPhone.startsWith('91'))) {
        cleanPhone = cleanPhone.replace(/^(\+91|91)/, '');
    }
    
    // Validate: must be exactly 10 digits starting with 6-9
    const phoneRegex = /^[6-9]\d{9}$/;
    if (!phoneRegex.test(cleanPhone)) {
        const errorMsg = cleanPhone.length !== 10 
            ? `Phone number must be exactly 10 digits (got ${cleanPhone.length} digits)`
            : 'Phone number must start with 6, 7, 8, or 9';
        
        return res.status(400).json({ 
            success: false, 
            error: 'Invalid phone number',
            details: errorMsg
        });
    }

    try {
        // Save to Supabase database
        const { data, error } = await supabase
            .from('contacts')
            .insert([
                {
                    parent_name: parentName,
                    kid_name: kidName,
                    school_name: schoolName,
                    area_pincode: areaPincode,
                    child_class: childClass,
                    board: board,
                    phone: cleanPhone, // Use normalized phone number
                    message: message || null
                }
            ])
            .select();

        if (error) {
            console.error('Supabase error:', error);
            console.error('Full error details:', JSON.stringify(error, null, 2));
            
            let errorMessage = 'Failed to save contact information';
            let hint = '';
            
            if (error.code === '42703') {
                hint = 'Database column missing. Please run supabase_migration_add_columns.sql in Supabase SQL Editor.';
            } else if (error.code === 'PGRST116' || error.message?.includes('does not exist')) {
                hint = 'Table may not exist. Please run supabase_migration.sql in Supabase SQL Editor.';
            } else if (error.message?.includes('JWT')) {
                hint = 'Invalid Supabase credentials. Please check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env file.';
            }
            
            return res.status(500).json({ 
                success: false, 
                error: errorMessage,
                details: error.message || 'Unknown database error',
                hint: hint
            });
        }

        const contactId = data[0].id;
        console.log(`New contact saved with ID: ${contactId}`);

        // Send email notification if configured
        const transporter = createTransporter();
        if (transporter && process.env.NOTIFY_EMAIL) {
            const mailOptions = {
                from: process.env.EMAIL_USER,
                to: process.env.NOTIFY_EMAIL,
                subject: `New Contact Form Submission - ${parentName}`,
                html: `
                    <h2>New Contact Form Submission</h2>
                    <p><strong>Parent's Name:</strong> ${parentName}</p>
                    <p><strong>Kid's Name:</strong> ${kidName}</p>
                    <p><strong>School Name:</strong> ${schoolName}</p>
                    <p><strong>Area Pincode:</strong> ${areaPincode}</p>
                    <p><strong>Child's Class:</strong> ${childClass}</p>
                    <p><strong>Board:</strong> ${board}</p>
                    <p><strong>Phone:</strong> ${phone}</p>
                    ${message ? `<p><strong>Message:</strong> ${message}</p>` : ''}
                    <p><strong>Submitted:</strong> ${new Date().toLocaleString()}</p>
                `
            };

            transporter.sendMail(mailOptions, (error, info) => {
                if (error) {
                    console.error('Email error:', error);
                } else {
                    console.log('Email sent:', info.response);
                }
            });
        }

        // Return success response
        res.json({ 
            success: true, 
            message: 'Contact information saved successfully',
            contactId: contactId
        });
    } catch (error) {
        console.error('Unexpected error:', error);
        return res.status(500).json({ 
            success: false, 
            error: 'An unexpected error occurred',
            details: error.message
        });
    }
});

// Get all contacts (for admin/viewing submissions)
app.get('/api/contacts', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('contacts')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Supabase error:', error);
            return res.status(500).json({ 
                success: false, 
                error: 'Failed to fetch contacts',
                details: error.message
            });
        }

        res.json({ success: true, contacts: data || [] });
    } catch (error) {
        console.error('Unexpected error:', error);
        return res.status(500).json({ 
            success: false, 
            error: 'An unexpected error occurred',
            details: error.message
        });
    }
});

// Get contact by ID
app.get('/api/contacts/:id', async (req, res) => {
    const id = req.params.id;
    
    try {
        const { data, error } = await supabase
            .from('contacts')
            .select('*')
            .eq('id', id)
            .single();

        if (error) {
            if (error.code === 'PGRST116') {
                // No rows returned
                return res.status(404).json({ 
                    success: false, 
                    error: 'Contact not found' 
                });
            }
            console.error('Supabase error:', error);
            return res.status(500).json({ 
                success: false, 
                error: 'Failed to fetch contact',
                details: error.message
            });
        }

        res.json({ success: true, contact: data });
    } catch (error) {
        console.error('Unexpected error:', error);
        return res.status(500).json({ 
            success: false, 
            error: 'An unexpected error occurred',
            details: error.message
        });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
    console.log(`API endpoints available at http://localhost:${PORT}/api`);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('Shutting down server...');
    // Supabase client doesn't require explicit connection closing
    process.exit(0);
});
