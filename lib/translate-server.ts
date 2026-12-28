import "server-only"
import { getUiLanguage } from "./ui-language-server"
import { translate } from "./strings"

export async function getTranslation() {
  const language = await getUiLanguage()
  return (message: string, ...values: (string | number)[]) => translate(language, message, ...values)
}
