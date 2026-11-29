-- Verplaats bekende statische modellen en landingsgestel-onderdelen meteen uit voertuigcategorieën.
UPDATE products
SET category_slug = 'overig', updated_at = now()
WHERE category_slug IN (
    'drones', 'helicopters', 'vliegtuigen', 'boten', 'tanks', 'werkvoertuigen', 'rc-autos'
  )
  AND name ~* '(karton|pappmodell|papiermodell|paper[[:space:]-]*model|papermodel|cardboard[[:space:]-]*model|doos[[:space:]-]+model|box[[:space:]-]+model|standmodell|static[[:space:]-]+model|plastikmodell|plastic[[:space:]-]+model[[:space:]-]+kit|papercraft|bouwplaat|puzzle[[:space:]-]+model|puzzelmodel|non[[:space:]-]+rc|not[[:space:]-]+rc|ohne[[:space:]-]+rc|zonder[[:space:]-]+rc|without[[:space:]-]+rc|sans[[:space:]-]+rc|sin[[:space:]-]+rc)';

UPDATE products
SET category_slug = 'onderdelen', updated_at = now()
WHERE category_slug IN (
    'drones', 'helicopters', 'vliegtuigen', 'boten', 'tanks', 'werkvoertuigen', 'rc-autos'
  )
  AND name ~* '(train[[:space:]-]+rentrant|train[[:space:]-]+d.?atterrissage|train[[:space:]-]+atterrissage|retractable[[:space:]-]+landing[[:space:]-]+gear|landing[[:space:]-]+gear)';

-- Queue productpagina's uit voertuigcategorieën opnieuw zodat de bijgewerkte Go-classifier ook
-- bestaande producten herindeelt. De crawler verwerkt de achterstand binnen zijn normale limiet.
UPDATE products
SET last_crawled_at = NULL
WHERE category_slug IN (
  'drones', 'helicopters', 'vliegtuigen', 'boten', 'tanks', 'werkvoertuigen', 'rc-autos'
)
AND last_crawled_at IS NOT NULL;
