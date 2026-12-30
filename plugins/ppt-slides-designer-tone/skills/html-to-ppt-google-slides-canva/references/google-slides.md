# Edit in Google Slides

Choose **Google Slides** in Studio. Both downloads work offline. Confirm the owner permits sending all included content to Google before uploading a file or pasting any code. Keep the interactive HTML and project JSON private. It contains extra images and source notes. Neither download includes the review history, other image options or motion video. Changes in Google stay separate from Studio.

## Convert the PowerPoint deck

1. Check the selected order and download the PPTX. This download preserves editable slide text and defaults to pictures for gallery plots. **Editable shapes and labels** lets you move individual chart marks. Shape edits do not recalculate values. Re-export from Studio after changing figures. The shapes choice applies only to the PPTX file. Test the optional font settings if the destination substitutes fonts. Studio embeds new picture crops. Review the entire deck before uploading. If editable text is unnecessary, use **Safe Share** in the main toolbar to download a picture-only PowerPoint instead.
2. In Drive choose **New → File upload**, then open the file with Google Slides. Edit it in Office format, or choose **File → Save as Google Slides** if conversion is available.
3. Compare fonts, line breaks, crops and contrast with the preview. Copy approved slides to an existing deck as needed. See Google's [upload instructions](https://support.google.com/a/users/answer/10665800) and [Office conversion guidance](https://support.google.com/drive/answer/9406611).

## Create native slides with an optional script

1. Open **Append editable slides with Apps Script**. Download the selected deck or current slide as plain text. Studio limits scripts to 2 MiB to keep copying manageable. Use PPTX for larger exports.
2. Review the code locally. It uses the [built-in Slides service](https://developers.google.com/apps-script/guides/slides) to append slides and [Utilities](https://developers.google.com/apps-script/reference/utilities/utilities) to decode JPEG crops. The file includes the exported content. Treat it as private.
3. In a **new private 16:9 Google presentation**, choose **Extensions → Apps Script**. Replace only the default sample with the entire text file. Pasting transfers the data to Google. A [bound script](https://developers.google.com/apps-script/guides/bound) stays with its presentation and may be visible to other editors.
4. Save and run `appendToneSlides` once. Check that access is [limited to the current presentation](https://developers.google.com/apps-script/guides/services/authorization). Stop if asked for broader access, billing, a trial or a paid upgrade. Do not deploy the script or enable advanced services.
5. Inspect the new slides. Text boxes and rectangles are editable. Pictures are replaceable JPEG crops. Text margins are approximate, and fonts may change. Copy only the slides you want into your destination. Keep the working presentation private.

Each run appends slides and leaves earlier slides in place, including the starter slide. A repeat run duplicates the slides. [Google limits](https://developers.google.com/apps-script/guides/services/quotas) or account restrictions can interrupt a run and leave partial results. Check the deck before trying again. Local tests simulate the Slides service. Live Google authorization, conversion and rendering remain unverified.
