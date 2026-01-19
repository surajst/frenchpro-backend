-- Supabase Database Migration
-- Run this SQL in your Supabase SQL Editor (Dashboard > SQL Editor)

-- Create contacts table
CREATE TABLE IF NOT EXISTS contacts (
  id BIGSERIAL PRIMARY KEY,
  parent_name TEXT NOT NULL,
  kid_name TEXT NOT NULL,
  school_name TEXT NOT NULL,
  area_pincode TEXT NOT NULL,
  child_class TEXT NOT NULL,
  board TEXT NOT NULL,
  phone TEXT NOT NULL,
  message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create an index on created_at for faster sorting
CREATE INDEX IF NOT EXISTS idx_contacts_created_at ON contacts(created_at DESC);

-- Optional: Enable Row Level Security (RLS)
-- Note: Service Role Key bypasses RLS, but this is good practice
ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;

-- Optional: Create a policy for service role access
-- (This is automatically bypassed when using Service Role Key)
CREATE POLICY "Allow service role full access"
ON contacts
FOR ALL
USING (true)
WITH CHECK (true);
