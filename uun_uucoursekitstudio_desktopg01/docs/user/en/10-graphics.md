# 10. Graphics

A course needs topic pictures (the tiles in the course menu) and pictures as answers of T04 and T05 questions. What exists and what is missing is on the **Graphics** tab.

## Image generation

Pictures can be created by an OpenAI image model. Turn it on first: **Settings… → Integrations → Picture generation (OpenAI) → Set up…**

- **Allow image generation**,
- **OpenAI API key** (stored encrypted; a key in the `OPENAI_API_KEY` environment variable takes precedence),
- **Model**: the default, another from the list, or **Another model…** with its name.

What leaves your computer: the image description is sent to OpenAI. Each image is paid by the OpenAI account of the key (cents per image). One request creates at most 4 images, and the same description is never paid twice.

A generated picture is saved to the `assets` folder of the course and uploaded to uuCourseKit when you publish.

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
