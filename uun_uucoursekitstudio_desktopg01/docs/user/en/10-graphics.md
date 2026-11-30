# 10. Graphics

A course needs topic pictures (the tiles in the course menu) and pictures as answers of T04 and T05 questions. What exists and what is missing is on the **Graphics** tab.

## Image generation

Pictures can be created by an OpenAI image model. Turn it on first: **Settings… → Integrations → Picture generation (OpenAI) → Set up…**

- **Allow image generation**,
- **OpenAI API key** (stored encrypted; a key in the `OPENAI_API_KEY` environment variable takes precedence),
- **Model**: the default, another from the list, or **Another model…** with its name.

What leaves your computer: the image description is sent to OpenAI. Each image is paid by the OpenAI account of the key (cents per image). One request creates at most 4 images, and the same description is never paid twice.

A generated picture is saved to the `assets` folder of the course and uploaded to uuCourseKit when you publish.

## Course background

uuStudyEngine shows the background from the course settings in uuCourseKit around the white content of the course. The **full** background is on the course pages (overview, topics), the **dimmed** one while studying lessons and tests. The picture is picked by the screen size (m, l, xl) and is shown over the gradient and the colour. Without colour settings the colours of the course logo are used.

The **Course background** card on the Graphics tab shows both variants, their state (*picture in uuCourseKit*, *new · uploaded on publish*, *removed on publish*) and colours: the main colour, the text tone (light text on a dark background) and the gradient. A new background is always made in both variants and all sizes:

- **Generate by the rules…** – a picture with OpenAI by the rules in the section **Pozadí kurzu** (and the colours in the section Grafika), the content of the course and your wish; **Show the prompt** shows what the model gets. Two pictures are generated: a wide one for large screens and a tall one for phones. The dimmed variant is made from the picture (blurred and darker).
- **Draw from the colours** – a calm gradient of the course colours with soft shapes, no model.
- **Choose a picture…** – your own picture (PNG, JPEG, WebP), cut from its centre to the shape of each size (m portrait for phones, l and xl 16 : 9).
- **Take over from a course…** – paste the address of another course in uuCourseKit (with `?bid=`); the app downloads its background pictures and colours and sets them on the open course.
- **Upload…** at the full or dimmed variant – your own picture for that variant only, used as it is.
- **Dimmed while studying** – either a quieter picture of its own (blurred and darker) or **the same picture as the full one** (fits a light, calm background, e.g. grey with a drawing in a corner). Applies to a new background.
- **Remove pictures** – the pictures are removed on publish and uuStudyEngine shows the gradient or the colour; **Take back** undoes a change not published yet.

The agent can do the same (the `course_background_*` tools), e.g. “propose rules for the background and generate it”. The preview and review of the course show the background as the student will see it: the content lies right on it, the texts outside the cards take the text tone. The background goes to uuCourseKit on **publish**.

## Picture style of the course

The **Picture style of the course** card shows the rules about pictures (the **Grafika** section of the course rules). Without them the default style is used: clean flat illustration, soft colours, light background, no text. For a consistent look:

- **Propose a style with the agent**: the agent proposes a few short rules for the audience and content and records them once you agree,
- **Edit in the rules**: opens the course rules.

## Topic pictures

The **Topic pictures** card tells how many topics have a picture and shows a grid of topics:

- **Generate missing (N)**: creates a picture for each topic without one, one by one, in the course style,
- **Ask the agent**: the agent does the same in the chat,
- **Transparent and tile-shaped (N)**: for new pictures makes the white background transparent and cuts the picture to the drawing in the tile shape (176 × 96); nothing is generated again,
- on a topic **Generate…** or **Regenerate…**: write what the picture should show differently (optional) and choose **Generate** or **To the agent**,
- **Open the topic** and a link to editing the prompt and picture in the topic editor.

A new picture carries a **new** tag until you publish.

### The picture in the topic editor

The topic editor has a **Topic picture** field: it shows the picture in uuCourseKit or the new one. **Choose file…** picks a picture from disk, **Generate…** opens the picture prompt in the course style, which you can edit before generating (**Create picture**). **Drop the new picture** discards it. Then save the topic. You can also write a **comment for the agent** on the picture; it is sent with your next message.

## Pictures in questions

The **Pictures in questions** card lists the T04 and T05 questions and, for each, how many answers miss a picture (*2 of 4 missing*). A click opens the question. Choose or generate an answer's picture right in the question editor (**Choose picture**, **Generate…** with a picture description). Pictures are uploaded separately for each language of the course.
