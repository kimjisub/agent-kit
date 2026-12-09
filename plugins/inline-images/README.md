# inline-images

Draws local images inside the Claude Code terminal.

- A reply that holds `![title](/absolute/path.png)` gets the picture under it. Markdown inside code is left as text
- A `Read` call that opened an image gets a preview under its row
- A picture is at most 20 rows tall; its width follows its shape. It is sent at about the size its cells show, so terminals that keep a small image budget (Orca: 32 MB a terminal) hold more of them
- A picture scrolled off screen is let go and sent again when it comes back, so one the terminal dropped is not left as a blank box
- `/image-size` opens a pane to change the size. `/image-size 70`, `/image-size read 50` and `/image-size reset` do the same from the prompt. The choice is kept across sessions. The pane and the command replies are in Korean

```
/plugin install inline-images --marketplace kimjisub/agent-kit
```

## Where it draws

- A terminal that speaks the kitty graphics protocol with Unicode placeholders: kitty, Ghostty, and Orca's terminal (Orca sets `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1` itself). Elsewhere the file path is shown in place of the picture
- PNG files up to 2 MB are drawn on any OS. JPEG, GIF, WebP and larger PNG files are converted with `sips`, so they need macOS
- Orca 1.4.272 draws terminal images at CSS pixel size, so on a high-density screen they look softer than the file

Works with [show](https://github.com/kimjisub/show): its PNG reports appear right in the terminal.

Checked on Claude Code 2.1.333 in Orca 1.4.272. It needs a Claude Code build with function hooks (`hooks/hooks.json` naming a `modules` entry).

Tests: `claude plugin test plugins/inline-images`.

---

Claude Code 터미널 안에 로컬 이미지를 그립니다.

- 답변에 `![제목](/절대/경로.png)` 가 있으면 그 아래에 그림을 그립니다. 코드 안의 마크다운은 글자로 둡니다
- `Read` 로 이미지를 열면 그 줄 아래에 미리보기를 그립니다
- 그림 높이는 최대 20줄이고 폭은 그림 비율을 따릅니다. 칸에 보이는 크기에 맞춰 줄여 보내서, 그림 저장 공간이 작은 터미널(Orca 는 터미널마다 32MB)도 여러 장을 들고 있습니다
- 화면 밖으로 나간 그림은 내려놓고, 다시 화면에 들어오면 새로 보냅니다. 터미널이 지운 그림이 빈 칸으로 남지 않습니다
- `/image-size` 로 크기를 바꾸는 창을 엽니다. `/image-size 70`, `/image-size read 50`, `/image-size reset` 은 입력창에서 바로 바꿉니다. 고른 크기는 다음 세션에도 남습니다

kitty 이미지 방식(Unicode placeholder)을 지원하는 터미널(kitty, Ghostty, Orca 터미널)에서 그림이 보이고, 그 밖에서는 파일 경로가 보입니다. 2MB 이하 PNG 는 어느 OS 에서나 그리고, 다른 형식과 더 큰 PNG 는 `sips` 로 바꾸므로 macOS 가 필요합니다. [show](https://github.com/kimjisub/show) 의 PNG 보고가 터미널에 바로 보입니다.
