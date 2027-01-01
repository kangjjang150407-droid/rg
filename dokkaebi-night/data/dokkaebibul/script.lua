-- 마지막 곡 전용: 밤이 짙어지고, 깨비의 노래가 체력을 조금씩 깎는다(이것만으로는 지지 않는다).
local DRAIN = { [0] = 0, 0.006, 0.011 } -- 쉬움, 보통, 어려움
local FLOOR = 0.5

function onCreatePost()
	for _, tag in ipairs({ 'sky', 'roofs', 'stalls', 'ground' }) do
		setProperty(tag .. '.color', getColorFromHex('B07A9C'))
	end
end

function opponentNoteHit(id, direction, noteType, isSustainNote)
	local hp, loss = getProperty('health'), DRAIN[difficulty] or 0
	if not isSustainNote and hp - loss > FLOOR then
		setProperty('health', hp - loss)
	end
end
