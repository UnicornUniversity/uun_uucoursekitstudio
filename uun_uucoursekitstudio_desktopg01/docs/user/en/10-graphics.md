# 10. Graphics

A course needs topic pictures (the tiles in the course menu) and pictures as answers of T04 and T05 questions. What exists and what is missing is on the **Graphics** tab.

## Course logo

The **Course logo** card is the first on the Graphics tab. It edits the visual settings of the course in uuCourseKit. The card header holds the **Logo · Icon · Sharing** switch and the **⋯** menu; the preview is on the left, the settings in groups on the right:

- **Text** – **Title** and **Subtitle** (separately for each language of the course; **Use the course name** fills in the name) and **Text colour**: **Light** (light text on a dark background) or **Dark**,
- **Background** – two colours and the direction of the gradient on one row, with a small sample of the gradient,
- **Picture** – a thumbnail of the picture and the buttons **Generate…**, **Choose…** (**uuCourseKit default**, **own link**, **none**) and **Remove**; below them **Placement**: **Up front** / **Watermark**,
- **More** (expands) – **Footer**, the address of a company logo.

The preview is drawn by the same component as in uuCourseKit (`Plus4U5Elements.Logo.View`) and scaled into a frame of one size for all three views, so nothing moves when you switch. **Icon** shows the icon enlarged and next to it at its real size of 32 px; **Sharing** shows the picture for sharing a link. The icon and the sharing picture are made from the logo on publish. Below the preview it says where each view is used. Offline the app shows its own tile instead of the preview. In a narrow window the preview and the settings are stacked.

### Generate the logo picture

**Generate…** opens a small panel: write what the picture should show (optional, e.g. *a LoRa antenna, IoT nodes*) and press **Generate**. The image model draws the picture by the rules in the Grafika section, the name and content of the course and the background colours of the logo: a simple symbol on a transparent background, cropped and centred, at most 256 px. It replaces the logo picture (instead of the uuCourseKit default monitor), and the icon and the sharing picture are then made from the logo. It is a logo edit like any other: shown at once, waiting for publish, and **⋯ → Take back the logo changes** takes it back. Generation is turned on in **Settings… → Picture generation**; when it is off, the card says so.

Edits stay with you until you publish the course. While any waits, the card shows the badge **waits for publish**; its tooltip tells which fields changed. The **⋯** menu offers:

- **Take back the logo changes** – sets the fields back to uuCourseKit (only while an edit waits),
- **Refresh the logo pictures** – draws and uploads the generated pictures again (e.g. after a failed upload),
- **Open Visual settings in uuCourseKit** – opens the visual settings of the course in the browser,
- **Ask the agent** – the agent proposes the whole logo, picture included, and sets it once you agree (the `course_logo_get`, `course_logo_set` and `course_logo_picture_generate` tools; the logo cannot be changed in Plan mode).

Further settings (a logo of its own, the picture for social networks, the icon, the top bar) are in **⋯ → Open Visual settings in uuCourseKit**.

The logo goes to uuCourseKit on [publish](11-versions-and-publishing.md#course-logo-on-publish): only the changed fields are sent, then the two generated pictures, for sharing (1200 × 630) and the icon (32 × 32). A picture uuCourseKit has of its own is not overwritten. Whoever may not change the visual settings gets a warning on publish; the content of the course is published anyway and the logo edits stay. The logo is also shown on the dashboard, in the course preview and (as the icon) in the course switcher.

## Image generation

Pictures can be created by an image model of OpenAI or Google (Nano Banana). Turn it on first: **Settings… → Integrations → Picture generation → Set up…**

- **Allow image generation**,
- **Service**: **OpenAI** or **Google (Nano Banana)**. Only the one you pick makes the pictures; each keeps its own key and model, so switching loses nothing,
- **OpenAI API key** or **Gemini API key** (stored encrypted; without a stored key the `OPENAI_API_KEY` or `GEMINI_API_KEY` environment variable is used). Google has no free tier for images: the account needs billing turned on,
- **Model**: the default, another from the list, or **Another model** with its name,
- **Quality**: with Google it sets the resolution (low 1K, medium 2K, high 4K).

What leaves your computer: the image description is sent to the service you picked. Each image is paid by the account of the key (cents per image). One request creates at most 4 images, and the same description is never paid twice.

A generated picture is saved to the `assets` folder of the course and uploaded to uuCourseKit when you publish.

## Course background

uuStudyEngine shows the background from the course settings in uuCourseKit around the white content of the course. The **full** background is on the course pages (overview, topics), the **dimmed** one while studying lessons and tests. The picture is picked by the screen size (m, l, xl) and is shown over the gradient and the colour. Without colour settings the colours of the course logo are used.

The **Course background** card on the Graphics tab shows both variants, their state (*picture in uuCourseKit*, *new · uploaded on publish*, *removed on publish*) and colours. There is one main action, **Generate…**, and the others are in the **⋯** menu. **A click on the preview of a variant** opens a popover with its colours (the main colour, the text tone, the gradient) and the upload of your own picture. A new background is always made in both variants and all sizes:

- **Generate…** – a picture by the image model, following the rules in the section **Pozadí kurzu** (and the colours in the section Grafika), the content of the course and your wish; **Show the prompt** shows what the model gets. Two pictures are generated: a wide one for large screens and a tall one for phones. The dimmed variant is made from the picture (blurred and darker).
- **⋯ → Draw from the colours** – a calm gradient of the course colours with soft shapes, no model.
- **⋯ → Choose a picture…** – your own picture (PNG, JPEG, WebP), cut from its centre to the shape of each size (m portrait for phones, l and xl 16 : 9).
- **⋯ → Take over from a course…** – paste the address of another course in uuCourseKit (with `?bid=`); the app downloads its background pictures and colours and sets them on the open course.
- **Upload** in the popover of the full or dimmed variant – your own picture for that variant only, used as it is.
- **Dimmed while studying** (in the **Generate…** panel) – either a quieter picture of its own (blurred and darker) or **the same picture as the full one** (fits a light, calm background, e.g. grey with a drawing in a corner). Applies to a new background.
- **⋯ → Remove pictures** – the pictures are removed on publish and uuStudyEngine shows the gradient or the colour; **Take back** undoes a change not published yet.

**⋯ → Ask the agent** hands the same to the agent in the chat. The agent can do the same (the `course_background_*` tools), e.g. “propose rules for the background and generate it”. The preview and review of the course show the background as the student will see it: the content lies right on it, the texts outside the cards take the text tone. The background goes to uuCourseKit on **publish**.

## Graphics rules

Above the cards there is one **Graphics rules** bar. It shows the number of rules about pictures (the **Grafika** section of the course rules). Without them the default style is used: clean flat illustration, soft colours, light background, no text. For a consistent look:

- **Propose with the agent**: when there are no rules, the agent proposes a few short rules for the audience and content and records them once you agree,
- **Edit**: opens the course rules.

## Topic pictures

The **Topic pictures** card tells how many topics have a picture and shows a grid of topics. There is one main action, the others are in the **⋯** menu:

- **Generate missing (N)**: creates a picture for each topic without one, one by one, in the course style,
- **⋯ → Ask the agent**: the agent does the same in the chat,
- **⋯ → Transparent and tile-shaped (N)**: for new pictures makes the white background transparent and cuts the picture to the drawing in the tile shape (176 × 96); nothing is generated again,
- on a topic **Generate** or **Regenerate**: write what the picture should show differently (optional) and choose **Generate** or **To the agent**,
- **Open the topic** and a link to editing the prompt and picture in the topic editor.

A new picture carries a **new** tag until you publish.

### The picture in the topic editor

The topic editor has a **Topic picture** field: it shows the picture in uuCourseKit or the new one. **Choose file** picks a picture from disk, **Generate** opens the picture prompt in the course style, which you can edit before generating (**Create picture**). **Drop the new picture** discards it. Then save the topic. You can also write a **comment for the agent** on the picture; it is sent with your next message.

## Pictures in questions

The **Pictures in questions** card lists the T04 and T05 questions and, for each, how many answers miss a picture (*2 of 4 missing*). A click opens the question. Choose or generate an answer's picture right in the question editor (**Choose picture**, **Generate** with a picture description). Pictures are uploaded separately for each language of the course.
