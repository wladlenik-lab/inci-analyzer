import re

class TextCleaner:
    @staticmethod
    def clean(text: str) -> str:
        """
        Cleans raw cosmetic composition text.
        Removes marketing prefixes, asterisks, percentages, and normalizes spacing.
        """
        # Remove prefixes
        prefixes = [r"состав:", r"ingredients:", r"inci:", r"composition:"]
        pattern = re.compile("|".join(prefixes), re.IGNORECASE)
        text = pattern.sub("", text)
        
        # Remove asterisk legends like "*ингредиент органически выращенный"
        text = re.sub(r'\*.*?(органическ|эфирн|certified|organic).*?($|\n)', '', text, flags=re.IGNORECASE)
        # Remove standalone asterisks attached to words
        text = text.replace('*', '')
        
        # НЕ удаляем проценты и ppm — они будут извлечены ConcentrationExtractor
        
        # Normalize spaces and newlines
        text = re.sub(r'\s+', ' ', text).strip()
        
        # Title case, but keeping some structure (don't break PEG-100)
        words = text.split()
        title_cased_words = []
        for word in words:
            if len(word) > 1 and word.isupper():
                title_cased_words.append(word.capitalize())
            else:
                title_cased_words.append(word.capitalize() if word.islower() else word)
                
        return " ".join(title_cased_words)
