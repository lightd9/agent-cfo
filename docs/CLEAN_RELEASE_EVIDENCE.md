# Clean release reproduction evidence

Source capture is complete. No completed verification result is recorded in this capture commit. Check the private release-result JSON for progress or failure. A successfully completed run writes its final record into the source snapshot and commits it separately as metadata; the verification clone intentionally remains at the original capture commit. Publish the source snapshot at releaseMetadataCommit, not the verification clone.
