ALTER TABLE creators ADD COLUMN gender TEXT;
--> statement-breakpoint
ALTER TABLE creators ADD COLUMN show_gender INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN gender TEXT;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN show_gender INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE creators SET gender = 'female' WHERE chamber_id IN ('CR-482910', 'CR-715830', 'CR-663092', 'CR-529341', 'CR-306918', 'CR-958431', 'CR-631857', 'CR-147963', 'CR-726148', 'CR-962805', 'CR-678124', 'CR-804362');
--> statement-breakpoint
UPDATE creators SET gender = 'male' WHERE chamber_id IN ('CR-391204', 'CR-118764', 'CR-847205', 'CR-492176', 'CR-274608', 'CR-805294', 'CR-389520', 'CR-514736', 'CR-243691', 'CR-135479', 'CR-457918');
--> statement-breakpoint
UPDATE creators SET gender = 'non-binary' WHERE chamber_id = 'CR-204517';
--> statement-breakpoint
UPDATE creators SET show_gender = 0 WHERE chamber_id = 'CR-306918';
