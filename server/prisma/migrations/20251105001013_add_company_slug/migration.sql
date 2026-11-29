-- Step 1: Add slug column as nullable
ALTER TABLE "Company" ADD COLUMN "slug" TEXT;

-- Step 2: Generate slugs for existing companies
-- Create a function to generate slug from name
DO $$
DECLARE
    company_record RECORD;
    base_slug TEXT;
    final_slug TEXT;
    counter INTEGER;
BEGIN
    FOR company_record IN SELECT id, name FROM "Company" WHERE slug IS NULL LOOP
        -- Generate base slug from company name
        base_slug := LOWER(REGEXP_REPLACE(REGEXP_REPLACE(COALESCE(company_record.name, 'company'), '[^\w\s-]', '', 'g'), '[\s_-]+', '-', 'g'));
        base_slug := TRIM(BOTH '-' FROM base_slug);
        
        -- Ensure slug is not empty
        IF base_slug = '' OR base_slug IS NULL THEN
            base_slug := 'company';
        END IF;
        
        -- Try base slug first
        final_slug := base_slug;
        counter := 1;
        
        -- Check if slug exists and increment counter until we find a unique one
        WHILE EXISTS (SELECT 1 FROM "Company" WHERE slug = final_slug) LOOP
            final_slug := base_slug || '-' || counter::TEXT;
            counter := counter + 1;
            
            -- Safety check to prevent infinite loop
            IF counter > 1000 THEN
                final_slug := base_slug || '-' || EXTRACT(EPOCH FROM NOW())::TEXT;
                EXIT;
            END IF;
        END LOOP;
        
        -- Update the company with the generated slug
        UPDATE "Company" SET slug = final_slug WHERE id = company_record.id;
    END LOOP;
END $$;

-- Step 3: Make slug required and add unique constraint
ALTER TABLE "Company" ALTER COLUMN "slug" SET NOT NULL;
CREATE UNIQUE INDEX "Company_slug_key" ON "Company"("slug");

-- Step 4: Remove unique constraint on name
DROP INDEX IF EXISTS "Company_name_key";

