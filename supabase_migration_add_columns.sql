-- Migration to add new columns to existing contacts table
-- Run this SQL in your Supabase SQL Editor if the table already exists

-- Add new columns to contacts table
ALTER TABLE contacts 
ADD COLUMN IF NOT EXISTS kid_name TEXT,
ADD COLUMN IF NOT EXISTS school_name TEXT,
ADD COLUMN IF NOT EXISTS area_pincode TEXT;

-- Update existing rows (optional - sets default values for existing records)
-- UPDATE contacts SET kid_name = 'N/A', school_name = 'N/A', area_pincode = 'N/A' WHERE kid_name IS NULL;

-- Make columns required (only if you want to enforce NOT NULL constraint)
-- Note: This will fail if there are existing NULL values, so run the UPDATE above first if needed
-- ALTER TABLE contacts 
-- ALTER COLUMN kid_name SET NOT NULL,
-- ALTER COLUMN school_name SET NOT NULL,
-- ALTER COLUMN area_pincode SET NOT NULL;
