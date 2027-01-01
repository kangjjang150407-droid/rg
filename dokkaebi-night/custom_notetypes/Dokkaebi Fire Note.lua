-- 도깨비불 노트: 누르면 안 된다. 그냥 지나가게 두면 피해가 없다.
local NAME = 'Dokkaebi Fire Note'
local DAMAGE = 0.3 -- 전체 체력은 2

function onCreate()
	for i = 0, getProperty('unspawnNotes.length') - 1 do
		if getPropertyFromGroup('unspawnNotes', i, 'noteType') == NAME then
			setPropertyFromGroup('unspawnNotes', i, 'texture', 'dokkaebi/firenote')
			-- 0.7 이상은 노트에 색 셰이더를 입히므로 꺼야 원래 색이 나온다.
			if version and tonumber(string.match(version, '^(%d+%.%d+)') or '0') >= 0.7 then
				setPropertyFromGroup('unspawnNotes', i, 'rgbShader.enabled', false)
			end
			setPropertyFromGroup('unspawnNotes', i, 'hitHealth', 0)
			setPropertyFromGroup('unspawnNotes', i, 'hitCausesMiss', false)
			setPropertyFromGroup('unspawnNotes', i, 'ignoreNote', true)
			setPropertyFromGroup('unspawnNotes', i, 'noteSplashDisabled', true)
		end
	end
end

function goodNoteHit(id, direction, noteType, isSustainNote)
	if noteType == NAME and not botPlay then
		setProperty('health', getProperty('health') - DAMAGE)
		cameraShake('game', 0.012, 0.2)
		cameraFlash('game', 'FF3D2E', 0.25, true)
	end
end
