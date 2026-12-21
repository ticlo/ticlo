## Icons

`functions/` contains the SVG backgrounds used by function icons and drag feedback,
organized by source under `functions/fontawesome/`, `functions/remixicon/`, and
`functions/custom/` (Ticlo-authored assets).
Each third-party source directory includes its own `LICENSE` file so individual SVGs
stay free of license comments.
`files/` contains custom file icons, matching Ant Design's file outline and using
`currentColor`. Run `pnpm build-icons` after editing SVGs; see
[icon assets](../docs/function-icons.md#svg-backgrounds).

Font Awesome assets are from [Font Awesome](https://github.com/FortAwesome/Font-Awesome/tree/090e6148d3f63a45b40e7cd8679bd4d64e58d75d/svgs)
and are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Remix Icon assets are from [Remix Icon](https://remixicon.com)
and are licensed under [Apache License 2.0](https://github.com/Remix-Design/RemixIcon/blob/master/License).
The area chart, line chart, stock, and custom file outlines are from
[Ant Design Icons](https://github.com/ant-design/ant-design-icons) and are licensed under MIT.
